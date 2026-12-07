import { type ReactNode, useState } from "react";
import { StyleSheet, View } from "react-native";
import { reelvault } from "@/client/runtime";
import { AppBar } from "@/components/ui/app-bar";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { AppTextInput } from "@/components/ui/app-text-input";
import { PageBody } from "@/components/ui/page-body";
import { Row } from "@/components/ui/row";
import { Screen } from "@/components/ui/screen";
import { SettingsBlock, SettingsSection } from "@/components/ui/settings-controls";
import { Stack } from "@/components/ui/stack";
import { showToast } from "@/components/ui/toast-store";
import { useChangePassword } from "@/features/settings/hooks";
import { deviceLabel, ipLabel, useSecuritySessions } from "@/features/settings/use-security-sessions";
import { translateError } from "@/i18n/error-text";
import { t } from "@/i18n/messages";
import { withBusy } from "@/lib/async";
import { detach } from "@/lib/detach";
import { layout, spacing, typography } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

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
	const { router, user, refresh, sessions, revoke, revokeOthers } = useSecuritySessions();
	const changePassword = useChangePassword();
	const [password, setPassword] = useState("");
	const [currentPassword, setCurrentPassword] = useState("");
	const [newPassword, setNewPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [totpCode, setTotpCode] = useState("");
	const [totpUri, setTotpUri] = useState<string | undefined>();
	const [backupCodes, setBackupCodes] = useState<string[] | undefined>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | undefined>();
	const [disablePassword, setDisablePassword] = useState("");

	const { colors } = useTheme();
	const twoFactorEnabled = user?.twoFactorEnabled === true;

	const runTwoFactor = async (action: () => Promise<void>): Promise<void> => {
		setError(undefined);
		await withBusy(setBusy, async () => {
			try {
				await action();
			} catch (actionError) {
				setError(translateError(actionError));
			}
		});
	};

	const submitPasswordChange = (): void => {
		setError(undefined);
		if (newPassword.length < 8) {
			setError(t().errorGeneric());
			return;
		}
		if (newPassword !== confirmPassword) {
			setError(t().securityPasswordMismatch());
			return;
		}
		changePassword.mutate(
			{ currentPassword, newPassword },
			{
				onSuccess: () => {
					setCurrentPassword("");
					setNewPassword("");
					setConfirmPassword("");
					showToast(t().securityPasswordChanged(), "success");
				},
				onError: (mutationError) => {
					setError(translateError(mutationError));
				},
			},
		);
	};

	const generateCodes = (): void => {
		detach(
			runTwoFactor(async () => {
				const result = await reelvault.auth.generateBackupCodes(disablePassword);
				setBackupCodes(result.backupCodes);
				setDisablePassword("");
			}),
		);
	};

	const enable = (): void => {
		detach(
			runTwoFactor(async () => {
				const result = await reelvault.auth.enableTwoFactor(password);
				setTotpUri(result.totpURI);
				setBackupCodes(result.backupCodes);
				setPassword("");
			}),
		);
	};

	const verify = (): void => {
		detach(
			runTwoFactor(async () => {
				await reelvault.auth.verifyTotp(totpCode);
				setTotpUri(undefined);
				setBackupCodes(undefined);
				setTotpCode("");
				await refresh();
			}),
		);
	};

	const disable = (): void => {
		detach(
			runTwoFactor(async () => {
				await reelvault.auth.disableTwoFactor(disablePassword);
				setDisablePassword("");
				await refresh();
			}),
		);
	};

	const renderTwoFactor = (): ReactNode => {
		if (twoFactorEnabled) {
			return (
				<SettingsBlock>
					<AppText variant="body">{t().securityTwoFactorOn()}</AppText>
					<AppTextInput label={t().securityPasswordLabel()} value={disablePassword} onChangeText={setDisablePassword} secureTextEntry />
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
		if (totpUri) {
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
					<AppTextInput label={t().totpLabel()} value={totpCode} onChangeText={setTotpCode} keyboardType="number-pad" maxLength={8} />
					<AppButton label={t().verifyButton()} loading={busy} onPress={() => verify()} />
				</SettingsBlock>
			);
		}
		return (
			<SettingsBlock>
				<AppText variant="body">{t().securityTwoFactorOff()}</AppText>
				<AppTextInput label={t().securityPasswordLabel()} value={password} onChangeText={setPassword} secureTextEntry />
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
						<AppTextInput label={t().securityCurrentPassword()} value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry />
						<AppTextInput label={t().securityNewPassword()} value={newPassword} onChangeText={setNewPassword} secureTextEntry />
						<AppTextInput label={t().securityConfirmPassword()} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry />
						<AppButton label={t().securityChangePassword()} loading={changePassword.isPending} onPress={() => submitPasswordChange()} />
					</SettingsBlock>
				</SettingsSection>
				{error ? <AppText variant="error">{error}</AppText> : null}
				<SettingsSection title={t().securityTwoFactorSection()}>{renderTwoFactor()}</SettingsSection>
				<SettingsSection title={t().securitySessionsSection()}>
					{(sessions?.data ?? []).map((session) => {
						const sessionMeta = `${ipLabel(session.ipAddress)} • ${new Date(session.createdAt).toLocaleDateString()}${session.isCurrent ? ` • ${t().securityCurrentSession()}` : ""}`;
						return (
							<Row gap="md" align="center" justify="space-between" key={session.id} style={styles.sessionRow}>
								<View style={styles.sessionInfo}>
									<AppText variant="body" numberOfLines={1}>
										{deviceLabel(session.userAgent)}
									</AppText>
									<AppText variant="caption">{sessionMeta}</AppText>
								</View>
								{session.isCurrent ? null : (
									<AppButton label={t().securityRevoke()} variant="ghost" onPress={() => revoke.mutate(session.id)} />
								)}
							</Row>
						);
					})}
					<SettingsBlock>
						<AppButton label={t().securityRevokeOthers()} variant="ghost" onPress={() => revokeOthers.mutate()} />
					</SettingsBlock>
				</SettingsSection>
			</PageBody>
		</Screen>
	);
}
