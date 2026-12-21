import type { ReactElement, ReactNode } from "react";
import { FlatList, ScrollView, View } from "react-native";

import { useSecurityScreen } from "@/common/features/settings/use-security-screen";
import { deviceLabel, sessionMeta, useSecuritySessions } from "@/common/features/settings/use-security-sessions";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { tvBleed, tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvPage } from "@/platforms/tv/ui/tv-page";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { TvTextField } from "@/platforms/tv/ui/tv-text-field";

type SecuritySession = NonNullable<ReturnType<typeof useSecuritySessions>["sessions"]>["data"][number];

const FORM_COLUMN_WIDTH = tvSize(380);

function SessionRow({
	session,
	onRevoke,
	disabled,
	loading,
}: {
	session: SecuritySession;
	onRevoke: () => void;
	disabled: boolean;
	loading: boolean;
}): ReactNode {
	return (
		<View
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
					{sessionMeta(session)}
				</TvText>
			</View>
			{session.isCurrent ? null : <TvButton label={t().securityRevoke()} disabled={disabled} loading={loading} onPress={onRevoke} />}
		</View>
	);
}

export default function TvSecurityScreen() {
	const { sessions, hasOtherSessions, sessionsIsPending, sessionsIsError, refetchSessions, revoke, revokeOthers } = useSecuritySessions();
	const {
		busy,
		passwordError,
		twoFactorError,
		twoFactorEnabled,
		currentPassword,
		setCurrentPassword,
		newPassword,
		setNewPassword,
		confirmPassword,
		setConfirmPassword,
		disablePassword,
		setDisablePassword,
		backupCodes,
		changePassword,
		submitPasswordChange,
		disable,
		generateCodes,
	} = useSecurityScreen({ clearBackupCodesOnDisable: true, separateErrors: true });

	let sessionsEmpty: ReactElement | undefined;
	if (sessionsIsPending) {
		sessionsEmpty = <TvText variant="body">{t().loadingGeneric()}</TvText>;
	} else if (sessionsIsError) {
		sessionsEmpty = (
			<View style={{ gap: tvMetrics.gap, alignItems: "flex-start" }}>
				<TvText variant="caption" color={tvColors.danger}>
					{t().errorGeneric()}
				</TvText>
				<TvButton label={t().retryButton()} onPress={() => detach(refetchSessions())} />
			</View>
		);
	} else if (sessions?.data.length === 0) {
		sessionsEmpty = <TvText variant="body">{t().securitySessionsEmpty()}</TvText>;
	}

	return (
		<TvPage title={t().settingsSecurity()}>
			<View style={{ flex: 1, flexDirection: "row", gap: 40 }}>
				<ScrollView
					style={[{ width: FORM_COLUMN_WIDTH + tvBleed.inner.paddingHorizontal * 2 }, tvBleed.outer]}
					contentContainerStyle={[tvBleed.inner, { gap: tvMetrics.rowGap, paddingBottom: 24 }]}
				>
					<TvText variant="heading">{t().securityPasswordSection()}</TvText>
					<TvTextField
						label={t().securityCurrentPassword()}
						value={currentPassword}
						onChangeText={setCurrentPassword}
						secureTextEntry
						autoCapitalize="none"
						autoCorrect={false}
						textContentType="password"
					/>
					<TvTextField
						label={t().securityNewPassword()}
						value={newPassword}
						onChangeText={setNewPassword}
						secureTextEntry
						autoCapitalize="none"
						autoCorrect={false}
						textContentType="newPassword"
					/>
					<TvTextField
						label={t().securityConfirmPassword()}
						value={confirmPassword}
						onChangeText={setConfirmPassword}
						secureTextEntry
						autoCapitalize="none"
						autoCorrect={false}
						textContentType="newPassword"
					/>
					{passwordError ? (
						<TvText variant="caption" color={tvColors.danger}>
							{passwordError}
						</TvText>
					) : null}
					<TvButton
						primary
						label={t().securityChangePassword()}
						loading={changePassword.isPending}
						disabled={changePassword.isPending}
						onPress={submitPasswordChange}
					/>
				</ScrollView>
				<FlatList
					removeClippedSubviews={false}
					style={[{ flex: 1 }, tvBleed.outer]}
					contentContainerStyle={[tvBleed.inner, { gap: tvMetrics.rowGap, paddingBottom: 24 }]}
					data={sessions?.data ?? []}
					keyExtractor={(session) => session.id}
					ListHeaderComponent={
						<View style={{ gap: tvMetrics.rowGap }}>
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
										textContentType="password"
									/>
									<View style={{ flexDirection: "row", flexWrap: "wrap", gap: tvMetrics.gap }}>
										<TvButton label={t().securityTwoFactorDisable()} loading={busy} disabled={busy} onPress={disable} />
										<TvButton label={t().securityGenerateBackupCodes()} loading={busy} disabled={busy} onPress={generateCodes} />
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
							{staleErrorVisible({ queryFailed: sessionsIsError, hasData: (sessions?.data.length ?? 0) > 0 }) ? (
								<View style={{ gap: tvMetrics.gap, alignItems: "flex-start" }}>
									<TvText variant="caption" color={tvColors.danger}>
										{t().errorGeneric()}
									</TvText>
									<TvButton label={t().retryButton()} onPress={() => detach(refetchSessions())} />
								</View>
							) : null}
						</View>
					}
					ListEmptyComponent={sessionsEmpty}
					ListFooterComponent={
						<View style={{ alignItems: "flex-start" }}>
							<TvButton
								label={t().securityRevokeOthers()}
								loading={revokeOthers.isPending}
								disabled={!hasOtherSessions || revokeOthers.isPending}
								onPress={() => revokeOthers.mutate()}
							/>
						</View>
					}
					renderItem={({ item }) => (
						<SessionRow session={item} disabled={revoke.isPending} loading={revoke.isPending} onRevoke={() => revoke.mutate(item.id)} />
					)}
				/>
			</View>
		</TvPage>
	);
}
