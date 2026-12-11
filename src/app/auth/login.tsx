import { StyleSheet, View } from "react-native";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { AppTextInput } from "@/components/ui/app-text-input";
import { AuthLayout } from "@/components/ui/auth-layout";
import { BrandLogo } from "@/components/ui/brand-logo";
import { rowStyle } from "@/components/ui/row-style";
import { Screen } from "@/components/ui/screen";
import { showToast } from "@/components/ui/toast-store";
import { useLoginScreen } from "@/features/session/use-login-screen";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { serverHost } from "@/lib/server-url";
import { spacing } from "@/lib/theme";
import { ThemeProvider, useTheme } from "@/lib/theme-context";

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
		serverVisible,
		setServerVisible,
		serverConnecting,
		activeServerUrl,
		canSubmit,
		submit,
		connectServer,
	} = useLoginScreen({ onServerConnected: (host) => showToast(t().serverConnected(host), "success") });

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
