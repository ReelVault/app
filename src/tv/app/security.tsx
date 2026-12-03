import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { queryClient } from "@/client/queries/query-client";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { showToast } from "@/components/ui/toast-store";
import { useSessionStore } from "@/features/session/session-store";
import { useAuthSessions, useChangePassword, useRevokeSession } from "@/features/settings/hooks";
import { t } from "@/i18n/messages";
import { withBusy } from "@/lib/async";
import { detach } from "@/lib/detach";
import { TvButton } from "@/tv/ui/tv-button";
import { TvPage } from "@/tv/ui/tv-page";
import { TvText } from "@/tv/ui/tv-text";
import { TvTextField } from "@/tv/ui/tv-text-field";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";

const FORM_COLUMN_WIDTH = 380;
const MIN_PASSWORD_LENGTH = 8;

function deviceLabel(userAgent: string | null): string {
	if (userAgent === null || userAgent.length === 0) return t().securityUnknownDevice();
	return userAgent;
}

function ipLabel(ipAddress: string | null): string {
	if (ipAddress === null || ipAddress.length === 0) return "—";
	return ipAddress;
}

export default function TvSecurityScreen() {
	const router = useRouter();
	const user = useSessionStore((state) => state.user);
	const refresh = useSessionStore((state) => state.refresh);
	const { data: sessions } = useAuthSessions();
	const revoke = useRevokeSession();
	const changePassword = useChangePassword();
	const revokeOthers = useMutation({
		mutationFn: () => reelvault.auth.revokeOtherSessions(),
		onSuccess: () => {
			detach(queryClient.invalidateQueries({ queryKey: [...queryKeys.me, "sessions"] }));
		},
	});
	const [currentPassword, setCurrentPassword] = useState("");
	const [newPassword, setNewPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [passwordError, setPasswordError] = useState<string | undefined>();
	const [disablePassword, setDisablePassword] = useState("");
	const [backupCodes, setBackupCodes] = useState<string[] | undefined>();
	const [twoFactorBusy, setTwoFactorBusy] = useState(false);
	const [twoFactorError, setTwoFactorError] = useState<string | undefined>();
	const twoFactorEnabled = user?.twoFactorEnabled === true;

	const runTwoFactor = (action: () => Promise<void>): void => {
		setTwoFactorError(undefined);
		detach(
			withBusy(setTwoFactorBusy, async () => {
				try {
					await action();
				} catch (actionError) {
					setTwoFactorError(actionError instanceof Error ? actionError.message : t().errorGeneric());
				}
			}),
		);
	};

	const submitPasswordChange = (): void => {
		setPasswordError(undefined);
		if (newPassword.length < MIN_PASSWORD_LENGTH) {
			setPasswordError(t().errorGeneric());
			return;
		}
		if (newPassword !== confirmPassword) {
			setPasswordError(t().securityPasswordMismatch());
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
					setPasswordError(mutationError instanceof Error ? mutationError.message : t().errorGeneric());
				},
			},
		);
	};

	const generateCodes = (): void => {
		runTwoFactor(async () => {
			const result = await reelvault.auth.generateBackupCodes(disablePassword);
			setBackupCodes(result.backupCodes);
			setDisablePassword("");
		});
	};

	const disable = (): void => {
		runTwoFactor(async () => {
			await reelvault.auth.disableTwoFactor(disablePassword);
			setDisablePassword("");
			setBackupCodes(undefined);
			await refresh();
		});
	};

	return (
		<TvPage title={t().settingsSecurity()} onBack={() => router.back()}>
			<View style={{ flex: 1, flexDirection: "row", gap: 40 }}>
				<ScrollView style={{ width: FORM_COLUMN_WIDTH }} contentContainerStyle={{ gap: tvMetrics.rowGap, paddingBottom: 24 }}>
					<TvText variant="heading">{t().securityPasswordSection()}</TvText>
					<TvTextField
						label={t().securityCurrentPassword()}
						value={currentPassword}
						onChangeText={setCurrentPassword}
						secureTextEntry
						autoCapitalize="none"
						autoCorrect={false}
					/>
					<TvTextField
						label={t().securityNewPassword()}
						value={newPassword}
						onChangeText={setNewPassword}
						secureTextEntry
						autoCapitalize="none"
						autoCorrect={false}
					/>
					<TvTextField
						label={t().securityConfirmPassword()}
						value={confirmPassword}
						onChangeText={setConfirmPassword}
						secureTextEntry
						autoCapitalize="none"
						autoCorrect={false}
					/>
					{passwordError ? (
						<TvText variant="caption" color={tvColors.danger}>
							{passwordError}
						</TvText>
					) : null}
					<TvButton primary label={t().securityChangePassword()} disabled={changePassword.isPending} onPress={submitPasswordChange} />
				</ScrollView>
				<ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: tvMetrics.rowGap, paddingBottom: 24 }}>
					<TvText variant="heading">{t().securityTwoFactorSection()}</TvText>
					<TvText variant="body">{twoFactorEnabled ? t().securityTwoFactorOn() : t().securityTwoFactorOffTv()}</TvText>
					{twoFactorEnabled ? (
						<View style={{ gap: tvMetrics.gap }}>
							<TvTextField
								label={t().securityPasswordLabel()}
								value={disablePassword}
								onChangeText={setDisablePassword}
								secureTextEntry
								autoCapitalize="none"
								autoCorrect={false}
							/>
							<View style={{ flexDirection: "row", flexWrap: "wrap", gap: tvMetrics.gap }}>
								<TvButton label={t().securityTwoFactorDisable()} disabled={twoFactorBusy} onPress={disable} />
								<TvButton label={t().securityGenerateBackupCodes()} disabled={twoFactorBusy} onPress={generateCodes} />
							</View>
							{backupCodes ? (
								<View style={{ gap: 4 }}>
									<TvText variant="caption">{t().securityBackupCodes()}</TvText>
									{backupCodes.map((code) => (
										<TvText key={code} variant="label">
											{code}
										</TvText>
									))}
								</View>
							) : null}
						</View>
					) : null}
					{twoFactorError ? (
						<TvText variant="caption" color={tvColors.danger}>
							{twoFactorError}
						</TvText>
					) : null}
					<TvText variant="heading">{t().securitySessionsSection()}</TvText>
					{(sessions?.data ?? []).map((session) => {
						const sessionMeta = `${ipLabel(session.ipAddress)} • ${new Date(session.createdAt).toLocaleDateString()}${session.isCurrent ? ` • ${t().securityCurrentSession()}` : ""}`;
						return (
							<View
								key={session.id}
								style={{
									flexDirection: "row",
									alignItems: "center",
									gap: tvMetrics.gap,
									padding: 16,
									borderRadius: tvMetrics.radius,
									backgroundColor: tvColors.surface,
								}}
							>
								<View style={{ flex: 1, gap: 2 }}>
									<TvText variant="label" numberOfLines={1}>
										{deviceLabel(session.userAgent)}
									</TvText>
									<TvText variant="caption" numberOfLines={1}>
										{sessionMeta}
									</TvText>
								</View>
								{session.isCurrent ? null : <TvButton label={t().securityRevoke()} onPress={() => revoke.mutate(session.id)} />}
							</View>
						);
					})}
					<View style={{ alignItems: "flex-start" }}>
						<TvButton label={t().securityRevokeOthers()} onPress={() => revokeOthers.mutate()} />
					</View>
				</ScrollView>
			</View>
		</TvPage>
	);
}
