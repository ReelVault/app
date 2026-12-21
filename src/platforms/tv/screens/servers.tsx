import { useRouter } from "expo-router";
import Plus from "lucide-react-native/icons/plus";
import { FlatList, View } from "react-native";

import type { ServerSummary } from "@/common/api/session-controller";
import { type Reachability, reachabilityLabel, useServersScreen } from "@/common/features/session/use-servers-screen";
import { t } from "@/common/i18n/messages";
import { isInsecureHttpUrl, serverAddressUsesCleartext, serverHost } from "@/common/lib/server-url";
import { tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvFocusable } from "@/platforms/tv/ui/tv-focusable";
import { TvPage } from "@/platforms/tv/ui/tv-page";
import { TvConfirmDialog } from "@/platforms/tv/ui/tv-panels";
import { TvText } from "@/platforms/tv/ui/tv-text";

const LIST_WIDTH = tvSize(760);
const DOT_SIZE = tvSize(12);

function reachabilityColor(state: Reachability): string {
	if (state === "online") return tvColors.online;
	if (state === "offline") return tvColors.offline;
	if (state === "blocked") return tvColors.warning;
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
	removeDisabled: boolean;
	onPick: () => void;
	onRemove: () => void;
}

function ServerRow({ server, state, active, removeDisabled, onPick, onRemove }: ServerRowProps) {
	const insecure = isInsecureHttpUrl(server.serverUrl);
	const cleartext = serverAddressUsesCleartext(server.serverUrl);
	let warning: string | undefined;
	if (insecure) warning = t().serversInsecureWarning();
	else if (cleartext) warning = t().connectInsecureWarning();
	const rowLabel = [server.userLabel ?? serverHost(server.serverUrl), active ? t().serversActive() : undefined, reachabilityLabel(state)]
		.filter((part): part is string => part !== undefined)
		.join(", ");
	return (
		<View style={{ flexDirection: "row", alignItems: "center", gap: tvMetrics.gap }}>
			<View style={{ flex: 1 }}>
				<TvFocusable ring={false} scale={1.02} accessibilityLabel={rowLabel} onPress={onPick}>
					{({ focused }) => {
						const primary = focused ? tvColors.focusText : tvColors.textPrimary;
						const secondary = focused ? tvColors.focusText : tvColors.textSecondary;
						let caption = server.serverUrl;
						let captionColor: string = secondary;
						let captionLines = 1;
						if (warning !== undefined) {
							caption = warning;
							captionColor = focused ? tvColors.focusText : tvColors.warning;
							captionLines = 2;
						}
						return (
							<View
								style={{
									flexDirection: "row",
									alignItems: "center",
									gap: 16,
									minHeight: tvSize(64),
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
										{server.userLabel ?? serverHost(server.serverUrl)}
									</TvText>
									<TvText variant="caption" color={captionColor} numberOfLines={captionLines}>
										{caption}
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
			<TvButton label={t().serversRemove()} disabled={removeDisabled} onPress={onRemove} />
		</View>
	);
}

export default function TvServersScreen() {
	const router = useRouter();
	const {
		servers,
		reachability,
		removalTarget,
		switchingId,
		removingId,
		errorMessage,
		activeServerUrl,
		pick,
		requestRemoval,
		confirmRemoval,
		cancelRemoval,
	} = useServersScreen();

	return (
		<TvPage title={t().serversTitle()}>
			<FlatList
				removeClippedSubviews={false}
				data={servers}
				keyExtractor={(server) => server.id}
				contentContainerStyle={{ width: LIST_WIDTH, alignSelf: "center", gap: tvMetrics.rowGap, paddingBottom: 24 }}
				ListEmptyComponent={<TvText variant="body">{t().serversEmpty()}</TvText>}
				renderItem={({ item: server }) => (
					<ServerRow
						server={server}
						state={reachability[server.id] ?? "checking"}
						active={server.serverUrl === activeServerUrl}
						removeDisabled={switchingId !== undefined || removingId !== undefined}
						onPick={() => pick(server)}
						onRemove={() => requestRemoval(server)}
					/>
				)}
				ListFooterComponent={
					<>
						<View style={{ alignItems: "flex-start" }}>
							<TvButton primary label={t().serversAdd()} icon={Plus} onPress={() => router.push("/connect")} />
						</View>
						{errorMessage ? (
							<TvText variant="caption" color={tvColors.danger}>
								{errorMessage}
							</TvText>
						) : null}
						{switchingId !== undefined || removingId !== undefined ? <TvText variant="caption">{t().loadingGeneric()}</TvText> : null}
					</>
				}
			/>
			{removalTarget !== undefined ? (
				<TvConfirmDialog
					title={t().serversRemoveConfirmTitle()}
					message={`${serverHost(removalTarget.serverUrl)}. ${t().serversRemoveConfirmMessage()}`}
					confirmLabel={t().serversRemove()}
					cancelLabel={t().confirmCancel()}
					onConfirm={confirmRemoval}
					onCancel={cancelRemoval}
				/>
			) : null}
		</TvPage>
	);
}
