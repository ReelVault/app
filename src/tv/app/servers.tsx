import { useRouter } from "expo-router";
import Plus from "lucide-react-native/icons/plus";
import { ScrollView, View } from "react-native";
import { sessionController } from "@/client/runtime";
import type { ServerSummary } from "@/client/session-controller";
import { showToast } from "@/components/ui/toast-store";
import { hostOf, type Reachability, useServersScreen } from "@/features/session/use-servers-screen";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { TvButton } from "@/tv/ui/tv-button";
import { TvFocusable } from "@/tv/ui/tv-focusable";
import { TvPage } from "@/tv/ui/tv-page";
import { TvConfirmPanel } from "@/tv/ui/tv-panels";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";

const LIST_WIDTH = 760;
const DOT_SIZE = 12;

function reachabilityColor(state: Reachability): string {
	if (state === "online") return tvColors.online;
	if (state === "offline") return tvColors.offline;
	return tvColors.border;
}

function rowBackground(focused: boolean, active: boolean) {
	if (focused) return tvColors.focusFill;
	return active ? tvColors.surfaceElevated : tvColors.surface;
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
	const {
		servers,
		setServers,
		reachability,
		removalTarget,
		setRemovalTarget,
		switchingId,
		errorMessage,
		activeServerUrl,
		pick,
		removeServer,
	} = useServersScreen();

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
