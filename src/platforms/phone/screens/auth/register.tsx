import { StyleSheet, View } from "react-native";

import { REGISTER_PASSWORD_MIN_LENGTH } from "@/common/features/session/auth-validation";
import { useRegisterScreen } from "@/common/features/session/use-register-screen";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { ThemeProvider } from "@/common/lib/theme-context";
import { BrandLogo } from "@/common/ui/brand-logo";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { AppTextInput } from "@/platforms/phone/ui/app-text-input";
import { AuthLayout } from "@/platforms/phone/ui/auth-layout";
import { Screen } from "@/platforms/phone/ui/screen";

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
					<AppTextInput
						value={password}
						onChangeText={setPassword}
						secureTextEntry
						textContentType="newPassword"
						placeholder={t().passwordLabel()}
					/>
					<AppText variant="caption">{t().passwordMinHint(REGISTER_PASSWORD_MIN_LENGTH)}</AppText>
					{errorMessage ? <AppText variant="error">{errorMessage}</AppText> : null}
					<AppButton label={t().registerButton()} loading={loading} disabled={loading || !canSubmit} onPress={() => detach(submit())} />
				</AuthLayout>
			</Screen>
		</ThemeProvider>
	);
}
