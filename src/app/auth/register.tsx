import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { AppTextInput } from "@/components/ui/app-text-input";
import { AuthLayout } from "@/components/ui/auth-layout";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Screen } from "@/components/ui/screen";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { withBusy } from "@/lib/async";
import { detach } from "@/lib/detach";
import { ThemeProvider } from "@/lib/theme-context";

const styles = StyleSheet.create({
	logo: {
		alignItems: "center",
	},
});

export default function RegisterScreen() {
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const register = useSessionStore((state) => state.register);
	const [username, setUsername] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [loading, setLoading] = useState(false);

	useEffect(() => {
		if (status === "ready") router.replace("/(main)/home");
		else if (status === "profileRequired") router.replace("/auth/profiles");
	}, [status, router]);

	const submit = (): Promise<void> =>
		withBusy(setLoading, async () => {
			await register(username, email, password);
		});

	return (
		<ThemeProvider forceScheme="dark">
			<Screen scroll>
				<AuthLayout>
					<View style={styles.logo}>
						<BrandLogo size={26} />
					</View>
					<AppText variant="heading">{t().registerTitle()}</AppText>
					<AppTextInput
						value={username}
						onChangeText={setUsername}
						autoCapitalize="none"
						autoCorrect={false}
						placeholder={t().registerName()}
					/>
					<AppTextInput
						value={email}
						onChangeText={setEmail}
						autoCapitalize="none"
						autoCorrect={false}
						keyboardType="email-address"
						placeholder={t().emailLabel()}
					/>
					<AppTextInput value={password} onChangeText={setPassword} secureTextEntry placeholder={t().passwordLabel()} />
					{errorMessage ? <AppText variant="error">{errorMessage}</AppText> : null}
					<AppButton
						label={t().registerButton()}
						loading={loading}
						disabled={
							loading || username.trim().length === 0 || email.trim().length === 0 || password.trim().length === 0 || password.length < 8
						}
						onPress={() => detach(submit())}
					/>
				</AuthLayout>
			</Screen>
		</ThemeProvider>
	);
}
