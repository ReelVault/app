import type { Profile, ProfilePolicy } from "@reelvault/sdk/common";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { FlatList, View } from "react-native";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { useSessionStore } from "@/features/session/session-store";
import { translateError } from "@/i18n/error-text";
import { t } from "@/i18n/messages";
import { resolveAssetUrl } from "@/lib/asset-url";
import { withBusy, withCleanup } from "@/lib/async";
import { detach } from "@/lib/detach";
import { TvAvatar } from "@/tv/ui/tv-avatar";
import { TvButton } from "@/tv/ui/tv-button";
import { TvFocusable } from "@/tv/ui/tv-focusable";
import { TvListRow } from "@/tv/ui/tv-list-row";
import { TvConfirmPanel } from "@/tv/ui/tv-panels";
import { TvText } from "@/tv/ui/tv-text";
import { TvTextField } from "@/tv/ui/tv-text-field";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";

const PIN_MAX_LENGTH = 8;
const PIN_MIN_LENGTH = 4;
const NON_DIGIT_REGEX = /\D/g;
const NO_POLICY = "";
const AVATAR_SIZE = 144;
const CARD_WIDTH = 200;
const FORM_WIDTH = 420;

type ProfilesMode = "pick" | "pin" | "create" | "logout";

function sanitizePin(value: string): string {
	return value.replace(NON_DIGIT_REGEX, "").slice(0, PIN_MAX_LENGTH);
}

function isValidPin(value: string): boolean {
	return value.length === 0 || (value.length >= PIN_MIN_LENGTH && value.length <= PIN_MAX_LENGTH);
}

function PinEntry({ profile, onCancel, onSelected }: { profile: Profile; onCancel: () => void; onSelected: () => void }): ReactNode {
	const selectProfile = useSessionStore((state) => state.selectProfile);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const [pin, setPin] = useState("");
	const [selecting, setSelecting] = useState(false);
	const submit = (): void => {
		if (pin.length === 0 || selecting) return;
		detach(
			withBusy(setSelecting, async () => {
				const switched = await selectProfile(profile.id, pin);
				if (switched) onSelected();
				else setPin("");
			}),
		);
	};
	return (
		<View style={{ width: FORM_WIDTH, gap: 16 }}>
			<TvText variant="heading">{t().pinForTitle(profile.name)}</TvText>
			<TvTextField
				label={t().pinLabel()}
				value={pin}
				onChangeText={(value) => setPin(sanitizePin(value))}
				secureTextEntry
				keyboardType="number-pad"
				maxLength={PIN_MAX_LENGTH}
				returnKeyType="done"
				onSubmitEditing={submit}
			/>
			{errorMessage ? (
				<TvText variant="caption" color={tvColors.danger}>
					{errorMessage}
				</TvText>
			) : null}
			<TvButton primary label={t().unlockButton()} disabled={selecting || pin.length === 0} onPress={submit} />
			<TvButton label={t().confirmCancel()} onPress={onCancel} />
		</View>
	);
}

function CreateProfileForm({
	policies,
	onDone,
	onCancel,
}: {
	policies: readonly ProfilePolicy[];
	onDone: () => void;
	onCancel: () => void;
}): ReactNode {
	const queryClient = useQueryClient();
	const [name, setName] = useState("");
	const [pin, setPin] = useState("");
	const [policyId, setPolicyId] = useState(NO_POLICY);
	const [creating, setCreating] = useState(false);
	const [error, setError] = useState<string | undefined>();
	const policyChoices = [NO_POLICY, ...policies.map((policy) => policy.id)];
	const policyLabel = policies.find((policy) => policy.id === policyId)?.name ?? t().profilePolicyNone();
	const cyclePolicy = (): void => {
		const index = policyChoices.indexOf(policyId);
		setPolicyId(policyChoices[(index + 1) % policyChoices.length] ?? NO_POLICY);
	};
	const create = (): void => {
		const trimmedName = name.trim();
		if (trimmedName.length === 0 || creating) return;
		if (!isValidPin(pin)) {
			setError(t().pinHint());
			return;
		}
		setError(undefined);
		detach(
			withBusy(setCreating, async () => {
				try {
					await reelvault.profiles.create({
						name: trimmedName,
						policyId: policyId === NO_POLICY ? null : policyId,
						...(pin.length > 0 ? { pin } : {}),
					});
					await queryClient.invalidateQueries({ queryKey: queryKeys.profiles });
					onDone();
				} catch (createError) {
					setError(translateError(createError));
				}
			}),
		);
	};
	return (
		<View style={{ width: FORM_WIDTH, gap: 16 }}>
			<TvText variant="heading">{t().addProfile()}</TvText>
			<TvTextField label={t().profileNameLabel()} value={name} onChangeText={setName} returnKeyType="next" />
			<TvTextField
				label={t().pinOptional()}
				value={pin}
				onChangeText={(value) => setPin(sanitizePin(value))}
				secureTextEntry
				keyboardType="number-pad"
				maxLength={PIN_MAX_LENGTH}
				returnKeyType="done"
				onSubmitEditing={create}
			/>
			<TvText variant="caption">{t().pinHint()}</TvText>
			{policies.length > 0 ? <TvListRow label={t().profilePolicyLabel()} value={policyLabel} onPress={cyclePolicy} /> : null}
			{error ? (
				<TvText variant="caption" color={tvColors.danger}>
					{error}
				</TvText>
			) : null}
			<TvButton primary label={t().createProfileButton()} disabled={creating} onPress={create} />
			<TvButton label={t().confirmCancel()} onPress={onCancel} />
		</View>
	);
}

function ProfileCard({
	profile,
	avatarUri,
	onChoose,
}: {
	profile: Profile;
	avatarUri: string | undefined;
	onChoose: () => void;
}): ReactNode {
	return (
		<TvFocusable
			ring
			scale={1.08}
			borderRadius={tvMetrics.radiusLg}
			accessibilityLabel={profile.name}
			onPress={onChoose}
			style={{ width: CARD_WIDTH, alignItems: "center", gap: 14, paddingVertical: 16 }}
		>
			{({ focused }) => (
				<>
					<TvAvatar uri={avatarUri} name={profile.name} size={AVATAR_SIZE} recyclingKey={profile.id} />
					<TvText
						variant="label"
						numberOfLines={1}
						color={focused ? tvColors.textPrimary : tvColors.textSecondary}
						style={{ maxWidth: CARD_WIDTH - 24, textAlign: "center" }}
					>
						{profile.name}
					</TvText>
				</>
			)}
		</TvFocusable>
	);
}

export default function TvProfilesScreen() {
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const selectProfile = useSessionStore((state) => state.selectProfile);
	const logout = useSessionStore((state) => state.logout);
	const clearError = useSessionStore((state) => state.clearError);
	const [mode, setMode] = useState<ProfilesMode>("pick");
	const [pinTarget, setPinTarget] = useState<Profile | undefined>();
	const switchingRef = useRef<string | null>(null);
	const [localError, setLocalError] = useState<string | undefined>();
	const [loggingOut, setLoggingOut] = useState(false);

	useEffect(() => {
		if (status === "anonymous") router.replace("/auth/login");
	}, [status, router]);

	const sessionReady = status === "profileRequired" || status === "ready";
	const profilesQuery = useQuery({
		queryKey: queryKeys.profiles,
		queryFn: () => reelvault.profiles.getAll(),
		enabled: sessionReady,
	});
	const { data: policyData } = useQuery({
		queryKey: queryKeys.profilePolicies,
		queryFn: () => reelvault.profiles.listPolicies(),
		enabled: sessionReady,
	});
	const profiles = profilesQuery.data?.data ?? [];
	const policies = policyData ?? [];

	const choose = async (profile: Profile): Promise<void> => {
		if (switchingRef.current !== null) return;
		setLocalError(undefined);
		clearError();
		switchingRef.current = profile.id;
		await withCleanup(
			async () => {
				try {
					const { hasPin } = await reelvault.profiles.getPinStatus(profile.id);
					if (hasPin) {
						setPinTarget(profile);
						setMode("pin");
						return;
					}
					const switched = await selectProfile(profile.id);
					if (switched) router.replace("/(main)/home");
				} catch {
					setLocalError(t().errorGeneric());
				}
			},
			() => {
				switchingRef.current = null;
			},
		);
	};

	const pickView = (
		<View style={{ alignItems: "center", gap: 40, width: "100%" }}>
			{profilesQuery.isLoading ? <TvText variant="body">{t().loadingProfiles()}</TvText> : null}
			{profilesQuery.isError ? (
				<View style={{ alignItems: "center", gap: 16 }}>
					<TvText variant="body">{t().errorGeneric()}</TvText>
					<TvButton label={t().retryButton()} onPress={() => detach(profilesQuery.refetch())} />
				</View>
			) : null}
			{profilesQuery.isSuccess ? (
				<FlatList
					horizontal
					data={profiles}
					keyExtractor={(profile) => profile.id}
					initialNumToRender={profiles.length}
					showsHorizontalScrollIndicator={false}
					contentContainerStyle={{ flexGrow: 1, justifyContent: "center", alignItems: "flex-start", gap: 24, paddingVertical: 24 }}
					renderItem={({ item }) => (
						<ProfileCard profile={item} avatarUri={resolveAssetUrl(serverUrl, item.avatarUrl)} onChoose={() => detach(choose(item))} />
					)}
				/>
			) : null}
			{localError || errorMessage ? (
				<TvText variant="caption" color={tvColors.danger}>
					{localError ?? errorMessage}
				</TvText>
			) : null}
			<View style={{ flexDirection: "row", gap: 16 }}>
				<TvButton label={t().addProfile()} onPress={() => setMode("create")} />
				<TvButton label={t().logoutButton()} onPress={() => setMode("logout")} />
			</View>
		</View>
	);

	const content = (() => {
		if (mode === "pin" && pinTarget !== undefined) {
			return (
				<PinEntry
					profile={pinTarget}
					onCancel={() => {
						setPinTarget(undefined);
						setMode("pick");
					}}
					onSelected={() => router.replace("/(main)/home")}
				/>
			);
		}
		if (mode === "create") {
			return <CreateProfileForm policies={policies} onDone={() => setMode("pick")} onCancel={() => setMode("pick")} />;
		}
		if (mode === "logout") {
			return (
				<TvConfirmPanel
					title={t().logoutConfirmTitle()}
					message={t().logoutConfirmMessage()}
					confirmLabel={t().logoutButton()}
					cancelLabel={t().confirmCancel()}
					onConfirm={() =>
						detach(
							withBusy(setLoggingOut, async () => {
								await logout();
							}),
						)
					}
					onCancel={() => setMode("pick")}
				/>
			);
		}
		return pickView;
	})();

	return (
		<View
			style={{
				flex: 1,
				alignItems: "center",
				justifyContent: "center",
				gap: 40,
				paddingHorizontal: tvMetrics.safeX,
				paddingVertical: tvMetrics.safeTop,
				backgroundColor: tvColors.background,
			}}
		>
			{mode === "pick" ? <TvText variant="hero">{t().profilesTitle()}</TvText> : null}
			{loggingOut ? <TvText variant="body">{t().loadingGeneric()}</TvText> : null}
			{content}
		</View>
	);
}
