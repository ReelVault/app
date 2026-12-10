import { useRouter } from "expo-router";
import Plus from "lucide-react-native/icons/plus";
import Trash2 from "lucide-react-native/icons/trash-2";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { sessionController } from "@/client/runtime";
import { AppBar } from "@/components/ui/app-bar";
import { AppButton } from "@/components/ui/app-button";
import { AppPressable } from "@/components/ui/app-pressable";
import { AppText } from "@/components/ui/app-text";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { rowStyle } from "@/components/ui/row-style";
import { Screen } from "@/components/ui/screen";
import { Stack } from "@/components/ui/stack";
import { showToast } from "@/components/ui/toast-store";
import { useSessionStore } from "@/features/session/session-store";
import { hostOf, type Reachability, useServersScreen } from "@/features/session/use-servers-screen";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { iconSize, layout, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

function dotColor(state: Reachability, colors: { online: string; offline: string; border: string }): string {
	if (state === "online") return colors.online;
	if (state === "offline") return colors.offline;
	return colors.border;
}

const createStyles = (colors: { surface: string }) =>
	StyleSheet.create({
		content: {},
		row: {
			...rowStyle({ gap: "md", align: "center" }),
			padding: spacing.lg,
			minHeight: layout.listRowMinHeight,
			borderRadius: radius.lg,
			backgroundColor: colors.surface,
		},
		rowPressed: {
			opacity: 0.8,
		},
		info: {
			flex: 1,
			gap: spacing.xs,
		},
		dot: {
			width: spacing.sm,
			height: spacing.sm,
			borderRadius: radius.sm,
			marginRight: spacing.sm,
		},
		remove: {
			padding: spacing.sm,
		},
		empty: {
			paddingVertical: spacing.xxl,
		},
	});

function useServersStyles() {
	const { colors } = useTheme();
	return useMemo(() => createStyles(colors), [colors]);
}

export default function ServersScreen() {
	const router = useRouter();
	const styles = useServersStyles();
	const { colors } = useTheme();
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

	return (
		<Screen scroll>
			<AppBar title={t().serversTitle()} onBack={() => router.back()} />
			<Stack gap="lg" style={styles.content}>
				{servers.length === 0 ? (
					<Stack gap="sm" align="center" style={styles.empty}>
						<AppText>{t().serversEmpty()}</AppText>
					</Stack>
				) : null}
				{servers.map((server) => {
					const state = reachability[server.id] ?? "checking";
					return (
						<AppPressable key={server.id} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]} onPress={() => pick(server)}>
							<View style={[styles.dot, { backgroundColor: dotColor(state, colors) }]} />
							<View style={styles.info}>
								<AppText variant="label" numberOfLines={1}>
									{hostOf(server.serverUrl)}
								</AppText>
								<AppText variant="caption" numberOfLines={1}>
									{server.userLabel ?? server.serverUrl}
								</AppText>
							</View>
							{server.serverUrl === activeServerUrl ? (
								<AppText variant="label" color={colors.accent}>
									{t().serversActive()}
								</AppText>
							) : null}
							<AppPressable
								style={styles.remove}
								hitSlop={8}
								onPress={() => {
									setRemovalTarget(server);
								}}
							>
								<Trash2 size={iconSize.md} color={colors.textMuted} />
							</AppPressable>
						</AppPressable>
					);
				})}
				<AppButton
					label={t().serversAdd()}
					variant="tonal"
					icon={<Plus size={iconSize.md} color={colors.textPrimary} />}
					onPress={() => router.push("/connect")}
				/>
				{errorMessage ? <AppText variant="error">{errorMessage}</AppText> : null}
				{switchingId !== undefined ? <AppText variant="caption">{t().loadingGeneric()}</AppText> : null}
			</Stack>
			<ConfirmDialog
				visible={removalTarget !== undefined}
				title={t().serversRemoveConfirmTitle()}
				message={removalTarget ? hostOf(removalTarget.serverUrl) : undefined}
				confirmLabel={t().serversRemove()}
				cancelLabel={t().confirmCancel()}
				destructive
				onConfirm={() => {
					if (removalTarget === undefined) return;
					detach(
						(async () => {
							await removeServer(removalTarget.id);
							setServers(sessionController.listServers());
							showToast(t().serversRemoveConfirmTitle(), "info");
							if (useSessionStore.getState().status === "onboarding") router.replace("/");
						})(),
					);
					setRemovalTarget(undefined);
				}}
				onCancel={() => setRemovalTarget(undefined)}
			/>
		</Screen>
	);
}
