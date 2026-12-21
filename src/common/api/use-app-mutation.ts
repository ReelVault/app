import { type QueryKey, useMutation, type UseMutationOptions, type UseMutationResult, useQueryClient } from "@tanstack/react-query";

import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { showToast } from "@/common/lib/toast-store";

import { attemptWithOutbox, isTransientMutationError, type QueuedOperationDraft } from "./mutation-outbox";
import { currentOutboxOwner, enqueueOperation } from "./outbox-runtime";

export interface AppMutationOptions<TData, TVariables, TContext> extends Omit<
	UseMutationOptions<TData | undefined, Error, TVariables, TContext>,
	"mutationFn" | "onError" | "onSettled" | "retry"
> {
	mutationFn: (variables: TVariables) => Promise<TData>;
	/** Query keys invalidated once the mutation settles, whether it succeeded, failed or queued. */
	invalidateOnSettled?: readonly QueryKey[] | undefined;
	onSettled?: ((data: TData | undefined, error: Error | null, variables: TVariables, context: TContext | undefined) => void) | undefined;
	/**
	 * Builds the persistent outbox operation for a transient failure. The optimistic
	 * state stands and the operation replays on reconnect; without it, a transient
	 * failure is retried once and then reported like any other error.
	 */
	outbox?: ((variables: TVariables) => QueuedOperationDraft) | undefined;
	onError?: ((error: Error, variables: TVariables, context: TContext | undefined) => void | Promise<void>) | undefined;
	retry?: boolean | number | ((failureCount: number, error: Error) => boolean) | undefined;
	/** Toast the generic error on a definitive failure. Defaults to true. */
	notifyOnError?: boolean | undefined;
}

/**
 * The one mutation policy for the app: run even while offline so a transient failure
 * can be queued (pausing would lose the intent if the app dies), retry transient
 * failures once, and toast definitive failures. The caller's onError runs first, so
 * optimistic rollbacks happen there; queued mutations never reach onError and resolve
 * with undefined data — the server answer arrives on replay.
 */
export function useAppMutation<TData, TVariables, TContext>(
	options: AppMutationOptions<TData, TVariables, TContext>,
): UseMutationResult<TData | undefined, Error, TVariables, TContext> {
	const { mutationFn, outbox, notifyOnError, onError, onSettled, invalidateOnSettled, retry, ...rest } = options;
	// The provider client active when the mutation runs: settling invalidates
	// that identity's cache even if the identity switched while in flight.
	const client = useQueryClient();
	return useMutation<TData | undefined, Error, TVariables, TContext>({
		...rest,
		networkMode: rest.networkMode ?? "always",
		retry: retry ?? ((failureCount, error) => failureCount < 1 && isTransientMutationError(error)),
		mutationFn: (variables) => {
			// Stamp the owner before the attempt: a switch during the (possibly long)
			// request must not queue this identity's operation under the new one.
			const owner = currentOutboxOwner();
			return attemptWithOutbox(
				() => mutationFn(variables),
				outbox === undefined
					? undefined
					: async () => {
							await enqueueOperation(outbox(variables), owner);
							showToast(t().errorNetwork(), "error");
						},
			);
		},
		onError: async (error, variables, context) => {
			await onError?.(error, variables, context);
			if (notifyOnError !== false) showToast(t().errorGeneric(), "error");
		},
		onSettled: (data, error, variables, context) => {
			if (invalidateOnSettled !== undefined) {
				for (const queryKey of invalidateOnSettled) detach(client.invalidateQueries({ queryKey }));
			}
			onSettled?.(data, error, variables, context);
		},
	});
}
