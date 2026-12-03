import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { sessionController } from "@/client/runtime";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { AppTextInput } from "@/components/ui/app-text-input";
import { AuthLayout } from "@/components/ui/auth-layout";
import { BrandLogo } from "@/components/ui/brand-logo";
import { rowStyle } from "@/components/ui/row";
import { Screen } from "@/components/ui/screen";
import { showToast } from "@/components/ui/toast-store";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { withBusy } from "@/lib/async";
import { detach } from "@/lib/detach";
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
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const totpRequired = useSessionStore((state) => state.totpRequired);
	const login = useSessionStore((state) => state.login);
	const verifyTotp = useSessionStore((state) => state.verifyTotp);
	const clearError = useSessionStore((state) => state.clearError);
	const connect = useSessionStore((state) => state.connect);
	const activeServerUrl = useSessionStore((state) => state.serverUrl);
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [totp, setTotp] = useState("");
	const [loading, setLoading] = useState(false);
	const [serverUrl, setServerUrl] = useState(() => activeServerUrl ?? sessionController.serverUrl ?? "");
	const [serverVisible, setServerVisible] = useState(false);
	const [serverConnecting, setServerConnecting] = useState(false);
	const { colors } = useTheme();

	useEffect(() => {
		if (status === "ready") router.replace("/(main)/home");
		else if (status === "profileRequired") router.replace("/auth/profiles");
	}, [status, router]);

	useEffect(() => {
		return () => clearError();
	}, [clearError]);

	const submit = (): Promise<void> =>
		withBusy(setLoading, async () => {
			if (totpRequired) await verifyTotp(totp);
			else await login(email, password);
		});

	const connectServer = (): Promise<void> =>
		withBusy(setServerConnecting, async () => {
			const connected = await connect(serverUrl);
			if (!connected) return;
			const host = new URL(useSessionStore.getState().serverUrl ?? serverUrl).host;
			setServerVisible(false);
			showToast(t().serverConnected(host), "success");
		});

	return (
		<ThemeProvider forceScheme="dark">
			<Screen>
				<AuthLayout>
					<View style={styles.logo}>
						<BrandLogo size={26} />
					</View>
					<AppButton
						label={`${t().currentServerLabel()}: ${activeServerUrl ? new URL(activeServerUrl).host : "—"}`}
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
						disabled={loading || (totpRequired ? totp.trim().length === 0 : email.trim().length === 0 || password.trim().length === 0)}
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
