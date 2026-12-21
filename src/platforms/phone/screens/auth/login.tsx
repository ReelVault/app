import { StyleSheet, View } from "react-native";

import { useLoginScreen } from "@/common/features/session/use-login-screen";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { serverHost } from "@/common/lib/server-url";
import { ThemeProvider, useTheme } from "@/common/lib/theme-context";
import { showToast } from "@/common/lib/toast-store";
import { BrandLogo } from "@/common/ui/brand-logo";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { AppTextInput } from "@/platforms/phone/ui/app-text-input";
import { AuthLayout } from "@/platforms/phone/ui/auth-layout";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { Screen } from "@/platforms/phone/ui/screen";
import { spacing } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	logo: {
		alignItems: "center",
	},
	footer: {
		...rowStyle({ gap: "sm", justify: "center" }),
		position: "absolute",
		bottom: spacing.xxl,
		left: 0,
		right: 0,
	},
});

export default function LoginScreen() {
	const { colors } = useTheme();
	const {
		router,
		errorMessage,
		totpRequired,
		email,
		setEmail,
		password,
		setPassword,
		totp,
		setTotp,
		loading,
		serverUrl,
		setServerUrl,
		insecureHttp,
		activeServerInsecure,
		activeServerCleartext,
		serverVisible,
		setServerVisible,
		serverConnecting,
		activeServerUrl,
		canSubmit,
		submit,
		connectServer,
	} = useLoginScreen({ onServerConnected: (host) => showToast(t().serverConnected(host), "success") });
	let activeServerWarning: string | undefined;
	if (activeServerInsecure) activeServerWarning = t().serversInsecureWarning();
	else if (activeServerCleartext) activeServerWarning = t().connectInsecureWarning();

	return (
		<ThemeProvider forceScheme="dark">
			<Screen>
				<AuthLayout>
					<View style={styles.logo}>
						<BrandLogo size={26} />
					</View>
					<AppButton
						label={`${t().currentServerLabel()}: ${serverHost(activeServerUrl)}`}
						variant="ghost"
						onPress={() => setServerVisible((visible) => !visible)}
					/>
					{activeServerWarning !== undefined ? (
						<AppText variant="caption" color={colors.warning}>
							{activeServerWarning}
						</AppText>
					) : null}
					{serverVisible ? (
						<>
							<AppTextInput
								label={t().serverAddressLabel()}
								value={serverUrl}
								onChangeText={setServerUrl}
								autoCapitalize="none"
								autoCorrect={false}
								keyboardType="url"
							/>
							{insecureHttp ? (
								<AppText variant="caption" color={colors.warning}>
									{t().connectInsecureWarning()}
								</AppText>
							) : null}
							<AppButton label={t().connectButton()} loading={serverConnecting} onPress={() => detach(connectServer())} />
							{errorMessage ? <AppText variant="error">{errorMessage}</AppText> : null}
						</>
					) : null}
					{totpRequired ? (
						<>
							<AppText variant="body">{t().totpPrompt()}</AppText>
							<AppTextInput
								value={totp}
								onChangeText={setTotp}
								keyboardType="number-pad"
								maxLength={8}
								autoComplete="one-time-code"
								placeholder={t().totpLabel()}
							/>
						</>
					) : (
						<>
							<AppTextInput
								value={email}
								onChangeText={setEmail}
								autoCapitalize="none"
								autoCorrect={false}
								keyboardType="email-address"
								textContentType="emailAddress"
								placeholder={t().emailLabel()}
							/>
							<AppTextInput
								value={password}
								onChangeText={setPassword}
								secureTextEntry
								textContentType="password"
								placeholder={t().passwordLabel()}
							/>
						</>
					)}
					{errorMessage && !serverVisible ? <AppText variant="error">{errorMessage}</AppText> : null}
					<AppButton
						label={totpRequired ? t().verifyButton() : t().loginButton()}
						loading={loading}
						disabled={loading || !canSubmit}
						onPress={() => detach(submit())}
					/>
					{totpRequired ? null : (
						<AppButton label={t().quickConnectButton()} variant="ghost" onPress={() => router.push("/auth/quick-connect")} />
					)}
					<AppButton label={t().updatesEntry()} variant="ghost" onPress={() => router.push("/updates")} />
				</AuthLayout>
				<View style={styles.footer}>
					<AppText variant="body">{t().loginNoAccount()}</AppText>
					<AppText variant="body" color={colors.accent} onPress={() => router.push("/auth/register")}>
						{t().registerLink()}
					</AppText>
				</View>
			</Screen>
		</ThemeProvider>
	);
}
