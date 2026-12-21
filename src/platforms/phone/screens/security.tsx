import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { TOTP_CODE_LENGTH } from "@/common/features/settings/security-form";
import { useSecurityScreen } from "@/common/features/settings/use-security-screen";
import { deviceLabel, sessionMeta, useSecuritySessions } from "@/common/features/settings/use-security-sessions";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { AppTextInput } from "@/platforms/phone/ui/app-text-input";
import { PageBody } from "@/platforms/phone/ui/page-body";
import { Row } from "@/platforms/phone/ui/row";
import { Screen } from "@/platforms/phone/ui/screen";
import { SettingsBlock, SettingsSection } from "@/platforms/phone/ui/settings-controls";
import { Stack } from "@/platforms/phone/ui/stack";
import { layout, spacing, typography } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	sessionRow: {
		padding: spacing.lg,
		minHeight: layout.listRowMinHeight,
	},
	sessionInfo: {
		flex: 1,
		gap: spacing.xs,
	},
	codesList: {
		fontFamily: "monospace",
		fontSize: typography.label,
	},
	uri: {
		fontSize: typography.caption,
	},
});

export default function SecurityScreen() {
	const { router, sessions, hasOtherSessions, sessionsIsPending, sessionsIsError, refetchSessions, revoke, revokeOthers } =
		useSecuritySessions();
	const {
		phase,
		busy,
		error,
		password,
		setPassword,
		currentPassword,
		setCurrentPassword,
		newPassword,
		setNewPassword,
		confirmPassword,
		setConfirmPassword,
		totpCode,
		setTotpCode,
		totpUri,
		backupCodes,
		disablePassword,
		setDisablePassword,
		changePassword,
		submitPasswordChange,
		enable,
		verify,
		disable,
		generateCodes,
	} = useSecurityScreen();

	const { colors } = useTheme();

	let sessionsContent: ReactNode = null;
	if (sessions?.data) {
		const sessionRows = sessions.data.map((session) => {
			return (
				<Row gap="md" align="center" justify="space-between" key={session.id} style={styles.sessionRow}>
					<View style={styles.sessionInfo}>
						<AppText variant="body" numberOfLines={1}>
							{deviceLabel(session.userAgent)}
						</AppText>
						<AppText variant="caption">{sessionMeta(session)}</AppText>
					</View>
					{session.isCurrent ? null : (
						<AppButton label={t().securityRevoke()} variant="ghost" disabled={revoke.isPending} onPress={() => revoke.mutate(session.id)} />
					)}
				</Row>
			);
		});
		sessionsContent = (
			<>
				{staleErrorVisible({ queryFailed: sessionsIsError, hasData: sessions.data.length > 0 }) ? (
					<SettingsBlock>
						<AppText variant="error">{t().errorGeneric()}</AppText>
						<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(refetchSessions())} />
					</SettingsBlock>
				) : null}
				{sessions.data.length === 0 ? <AppText variant="body">{t().securitySessionsEmpty()}</AppText> : sessionRows}
			</>
		);
	} else if (sessionsIsPending) {
		sessionsContent = (
			<SettingsBlock>
				<AppText variant="body">{t().loadingGeneric()}</AppText>
			</SettingsBlock>
		);
	} else if (sessionsIsError) {
		sessionsContent = (
			<SettingsBlock>
				<AppText variant="error">{t().errorGeneric()}</AppText>
				<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(refetchSessions())} />
			</SettingsBlock>
		);
	}

	const renderTwoFactor = (): ReactNode => {
		if (phase === "enabled") {
			return (
				<SettingsBlock>
					<AppText variant="body">{t().securityTwoFactorOn()}</AppText>
					<AppTextInput
						label={t().securityPasswordLabel()}
						value={disablePassword}
						onChangeText={setDisablePassword}
						secureTextEntry
						textContentType="password"
					/>
					<AppButton label={t().securityTwoFactorDisable()} variant="danger" loading={busy} onPress={() => disable()} />
					<AppButton label={t().securityGenerateBackupCodes()} variant="tonal" loading={busy} onPress={() => generateCodes()} />
					{backupCodes ? (
						<Stack gap="xs">
							<AppText variant="caption">{t().securityBackupCodes()}</AppText>
							<AppText style={[styles.codesList, { color: colors.textPrimary }]}>{backupCodes.join("\n")}</AppText>
						</Stack>
					) : null}
				</SettingsBlock>
			);
		}
		if (phase === "enrolling") {
			return (
				<SettingsBlock>
					<AppText variant="body">{t().securityTwoFactorScan()}</AppText>
					<AppText variant="caption" style={styles.uri} selectable>
						{totpUri}
					</AppText>
					{backupCodes ? (
						<Stack gap="xs">
							<AppText variant="caption">{t().securityBackupCodes()}</AppText>
							<AppText style={[styles.codesList, { color: colors.textPrimary }]}>{backupCodes.join("\n")}</AppText>
						</Stack>
					) : null}
					<AppTextInput
						label={t().totpLabel()}
						value={totpCode}
						onChangeText={setTotpCode}
						keyboardType="number-pad"
						maxLength={TOTP_CODE_LENGTH}
						textContentType="oneTimeCode"
					/>
					<AppButton label={t().verifyButton()} loading={busy} onPress={() => verify()} />
				</SettingsBlock>
			);
		}
		return (
			<SettingsBlock>
				<AppText variant="body">{t().securityTwoFactorOff()}</AppText>
				<AppTextInput
					label={t().securityPasswordLabel()}
					value={password}
					onChangeText={setPassword}
					secureTextEntry
					textContentType="password"
				/>
				<AppButton label={t().securityTwoFactorEnable()} loading={busy} onPress={() => enable()} />
			</SettingsBlock>
		);
	};

	return (
		<Screen scroll>
			<AppBar title={t().settingsSecurity()} onBack={() => router.back()} />
			<PageBody>
				<SettingsSection title={t().securityPasswordSection()}>
					<SettingsBlock>
						<AppTextInput
							label={t().securityCurrentPassword()}
							value={currentPassword}
							onChangeText={setCurrentPassword}
							secureTextEntry
							textContentType="password"
						/>
						<AppTextInput
							label={t().securityNewPassword()}
							value={newPassword}
							onChangeText={setNewPassword}
							secureTextEntry
							textContentType="newPassword"
						/>
						<AppTextInput
							label={t().securityConfirmPassword()}
							value={confirmPassword}
							onChangeText={setConfirmPassword}
							secureTextEntry
							textContentType="newPassword"
						/>
						<AppButton label={t().securityChangePassword()} loading={changePassword.isPending} onPress={() => submitPasswordChange()} />
					</SettingsBlock>
				</SettingsSection>
				{error ? <AppText variant="error">{error}</AppText> : null}
				<SettingsSection title={t().securityTwoFactorSection()}>{renderTwoFactor()}</SettingsSection>
				<SettingsSection title={t().securitySessionsSection()}>
					{sessionsContent}
					<SettingsBlock>
						<AppButton
							label={t().securityRevokeOthers()}
							variant="ghost"
							disabled={!hasOtherSessions || revokeOthers.isPending}
							onPress={() => revokeOthers.mutate()}
						/>
					</SettingsBlock>
				</SettingsSection>
			</PageBody>
		</Screen>
	);
}
