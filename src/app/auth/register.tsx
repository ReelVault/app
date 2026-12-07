import { StyleSheet, View } from "react-native";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { AppTextInput } from "@/components/ui/app-text-input";
import { AuthLayout } from "@/components/ui/auth-layout";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Screen } from "@/components/ui/screen";
import { useRegisterScreen } from "@/features/session/use-register-screen";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { ThemeProvider } from "@/lib/theme-context";

const styles = StyleSheet.create({
	logo: {
		alignItems: "center",
	},
});

export default function RegisterScreen() {
	const { errorMessage, username, setUsername, email, setEmail, password, setPassword, loading, canSubmit, submit } = useRegisterScreen();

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
					<AppButton label={t().registerButton()} loading={loading} disabled={loading || !canSubmit} onPress={() => detach(submit())} />
				</AuthLayout>
			</Screen>
		</ThemeProvider>
	);
}
