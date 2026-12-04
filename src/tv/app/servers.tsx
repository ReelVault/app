import { useRouter } from "expo-router";
import Plus from "lucide-react-native/icons/plus";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { createProbeClient, sessionController } from "@/client/runtime";
import type { ServerSummary } from "@/client/session-controller";
import { showToast } from "@/components/ui/toast-store";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { withCleanup } from "@/lib/async";
import { detach } from "@/lib/detach";
import { TvButton } from "@/tv/ui/tv-button";
import { TvFocusable } from "@/tv/ui/tv-focusable";
import { TvPage } from "@/tv/ui/tv-page";
import { TvConfirmPanel } from "@/tv/ui/tv-panels";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";

type Reachability = "checking" | "online" | "offline";

const LIST_WIDTH = 760;
const DOT_SIZE = 12;

function reachabilityColor(state: Reachability): string {
	if (state === "online") return tvColors.online;
	if (state === "offline") return tvColors.offline;
	return tvColors.border;
}

function hostOf(serverUrl: string): string {
	return new URL(serverUrl).host;
}

function rowBackground(focused: boolean, active: boolean) {
	if (focused) return tvColors.focusFill;
	return active ? tvColors.surfaceElevated : tvColors.surface;
}

function announceSwitch(server: ServerSummary): void {
	const state = useSessionStore.getState();
	const host = hostOf(server.serverUrl);
	if (state.errorMessage !== undefined || state.status === "serverUnreachable") showToast(t().serversSwitchFail(), "error");
	else if (state.status === "ready") showToast(t().serverConnected(host), "success");
	else showToast(t().serversSwitchedLogin(host), "info");
}

interface ServerRowProps {
	server: ServerSummary;
	state: Reachability;
	active: boolean;
	onPick: () => void;
	onRemove: () => void;
}

function ServerRow({ server, state, active, onPick, onRemove }: ServerRowProps) {
	return (
		<View style={{ flexDirection: "row", alignItems: "center", gap: tvMetrics.gap }}>
			<View style={{ flex: 1 }}>
				<TvFocusable ring={false} scale={1.02} onPress={onPick}>
					{({ focused }) => {
						const primary = focused ? tvColors.focusText : tvColors.textPrimary;
						const secondary = focused ? tvColors.focusText : tvColors.textSecondary;
						return (
							<View
								style={{
									flexDirection: "row",
									alignItems: "center",
									gap: 16,
									minHeight: 64,
									paddingHorizontal: 20,
									borderRadius: tvMetrics.radius,
									backgroundColor: rowBackground(focused, active),
								}}
							>
								<View
									style={{
										width: DOT_SIZE,
										height: DOT_SIZE,
										borderRadius: DOT_SIZE / 2,
										backgroundColor: reachabilityColor(state),
									}}
								/>
								<View style={{ flex: 1, gap: 2 }}>
									<TvText variant="label" color={primary} numberOfLines={1}>
										{server.userLabel ?? hostOf(server.serverUrl)}
									</TvText>
									<TvText variant="caption" color={secondary} numberOfLines={1}>
										{server.serverUrl}
									</TvText>
								</View>
								{active ? (
									<TvText variant="label" color={focused ? tvColors.focusText : tvColors.accent}>
										{t().serversActive()}
									</TvText>
								) : null}
							</View>
						);
					}}
				</TvFocusable>
			</View>
			<TvButton label={t().serversRemove()} onPress={onRemove} />
		</View>
	);
}

export default function TvServersScreen() {
	const router = useRouter();
	const switchServer = useSessionStore((state) => state.switchServer);
	const removeServer = useSessionStore((state) => state.removeServer);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const activeServerUrl = useSessionStore((state) => state.serverUrl);
	const [servers, setServers] = useState<ServerSummary[]>(() => sessionController.listServers());
	const [reachability, setReachability] = useState<Record<string, Reachability>>({});
	const [removalTarget, setRemovalTarget] = useState<ServerSummary | undefined>();
	const [switchingId, setSwitchingId] = useState<string | undefined>();

	useEffect(() => {
		const check = async (): Promise<void> => {
			const entries = sessionController.listServers();
			setReachability((previous) => {
				const next = { ...previous };
				for (const server of entries) next[server.id] = "checking";
				return next;
			});
			await Promise.all(
				entries.map(async (server) => {
					const probe = createProbeClient(server.serverUrl);
					const reachable = await probe.health.check().then(
						() => true,
						() => false,
					);
					setReachability((previous) => ({ ...previous, [server.id]: reachable ? "online" : "offline" }));
				}),
			);
		};
		detach(check());
	}, []);

	const pick = (server: ServerSummary): void => {
		if (switchingId !== undefined) return;
		setSwitchingId(server.id);
		detach(
			withCleanup(
				async () => {
					await switchServer(server.id);
					announceSwitch(server);
				},
				() => setSwitchingId(undefined),
			),
		);
	};

	const confirmRemoval = (): void => {
		if (removalTarget === undefined) return;
		const target = removalTarget;
		setRemovalTarget(undefined);
		detach(
			(async () => {
				await removeServer(target.id);
				setServers(sessionController.listServers());
				showToast(t().serversRemoveConfirmTitle(), "info");
			})(),
		);
	};

	return (
		<TvPage title={t().serversTitle()} onBack={() => router.back()}>
			<ScrollView contentContainerStyle={{ width: LIST_WIDTH, alignSelf: "center", gap: tvMetrics.rowGap, paddingBottom: 24 }}>
				{removalTarget !== undefined ? (
					<TvConfirmPanel
						title={t().serversRemoveConfirmTitle()}
						message={`${hostOf(removalTarget.serverUrl)}. ${t().serversRemoveConfirmMessage()}`}
						confirmLabel={t().serversRemove()}
						cancelLabel={t().confirmCancel()}
						onConfirm={confirmRemoval}
						onCancel={() => setRemovalTarget(undefined)}
					/>
				) : (
					<>
						{servers.length === 0 ? <TvText variant="body">{t().serversEmpty()}</TvText> : null}
						{servers.map((server) => (
							<ServerRow
								key={server.id}
								server={server}
								state={reachability[server.id] ?? "checking"}
								active={server.serverUrl === activeServerUrl}
								onPick={() => pick(server)}
								onRemove={() => setRemovalTarget(server)}
							/>
						))}
						<View style={{ alignItems: "flex-start" }}>
							<TvButton primary label={t().serversAdd()} icon={Plus} onPress={() => router.push("/connect")} />
						</View>
						{errorMessage ? (
							<TvText variant="caption" color={tvColors.danger}>
								{errorMessage}
							</TvText>
						) : null}
						{switchingId !== undefined ? <TvText variant="caption">{t().loadingGeneric()}</TvText> : null}
					</>
				)}
			</ScrollView>
		</TvPage>
	);
}
