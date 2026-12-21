import { useRouter } from "expo-router";
import Plus from "lucide-react-native/icons/plus";
import Trash2 from "lucide-react-native/icons/trash-2";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";

import { useSessionStore } from "@/common/features/session/session-store";
import { type Reachability, reachabilityLabel, useServersScreen } from "@/common/features/session/use-servers-screen";
import { t } from "@/common/i18n/messages";
import { isInsecureHttpUrl, serverAddressUsesCleartext, serverHost } from "@/common/lib/server-url";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { ConfirmDialog } from "@/platforms/phone/ui/confirm-dialog";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { Screen } from "@/platforms/phone/ui/screen";
import { Stack } from "@/platforms/phone/ui/stack";
import { iconSize, layout, radius, spacing } from "@/platforms/phone/ui/tokens";

function dotColor(state: Reachability, colors: { online: string; offline: string; border: string; warning: string }): string {
	if (state === "online") return colors.online;
	if (state === "offline") return colors.offline;
	if (state === "blocked") return colors.warning;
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
		reachability,
		removalTarget,
		switchingId,
		removingId,
		errorMessage,
		activeServerUrl,
		goBack,
		pick,
		requestRemoval,
		confirmRemoval,
		cancelRemoval,
	} = useServersScreen({
		onAfterRemoval: () => {
			if (useSessionStore.getState().status === "onboarding") router.replace("/");
		},
	});

	return (
		<Screen scroll>
			<AppBar title={t().serversTitle()} onBack={goBack} />
			<Stack gap="lg" style={styles.content}>
				{servers.length === 0 ? (
					<Stack gap="sm" align="center" style={styles.empty}>
						<AppText>{t().serversEmpty()}</AppText>
					</Stack>
				) : null}
				{servers.map((server) => {
					const state = reachability[server.id] ?? "checking";
					const isActive = server.serverUrl === activeServerUrl;
					const insecure = isInsecureHttpUrl(server.serverUrl);
					const cleartext = serverAddressUsesCleartext(server.serverUrl);
					let warning: string | undefined;
					if (insecure) warning = t().serversInsecureWarning();
					else if (cleartext) warning = t().connectInsecureWarning();
					const rowLabel = [serverHost(server.serverUrl), isActive ? t().serversActive() : undefined, reachabilityLabel(state)]
						.filter((part): part is string => part !== undefined)
						.join(", ");
					return (
						<AppPressable
							key={server.id}
							style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
							accessibilityLabel={rowLabel}
							onPress={() => pick(server)}
						>
							<View style={[styles.dot, { backgroundColor: dotColor(state, colors) }]} />
							<View style={styles.info}>
								<AppText variant="label" numberOfLines={1}>
									{serverHost(server.serverUrl)}
								</AppText>
								{warning !== undefined ? (
									<AppText variant="caption" color={colors.warning} numberOfLines={2}>
										{warning}
									</AppText>
								) : (
									<AppText variant="caption" numberOfLines={1}>
										{server.userLabel ?? server.serverUrl}
									</AppText>
								)}
							</View>
							{isActive ? (
								<AppText variant="label" color={colors.accent}>
									{t().serversActive()}
								</AppText>
							) : null}
							<AppPressable
								style={styles.remove}
								hitSlop={8}
								accessibilityLabel={t().serversRemove()}
								disabled={switchingId !== undefined || removingId !== undefined}
								onPress={() => requestRemoval(server)}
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
				{switchingId !== undefined || removingId !== undefined ? <AppText variant="caption">{t().loadingGeneric()}</AppText> : null}
			</Stack>
			<ConfirmDialog
				visible={removalTarget !== undefined}
				title={t().serversRemoveConfirmTitle()}
				message={removalTarget ? serverHost(removalTarget.serverUrl) : undefined}
				confirmLabel={t().serversRemove()}
				cancelLabel={t().confirmCancel()}
				destructive
				onConfirm={confirmRemoval}
				onCancel={cancelRemoval}
			/>
		</Screen>
	);
}
