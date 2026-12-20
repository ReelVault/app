import { REGISTER_PASSWORD_MIN_LENGTH } from "@/common/features/session/auth-validation";
import { useRegisterScreen } from "@/common/features/session/use-register-screen";
import { t } from "@/common/i18n/messages";
import { BrandLogo } from "@/common/ui/brand-logo";
import { tvColors, tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvSplitLayout } from "@/platforms/tv/ui/tv-split-layout";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { TvTextField } from "@/platforms/tv/ui/tv-text-field";

export default function TvRegisterScreen() {
	const { router, errorMessage, username, setUsername, email, setEmail, password, setPassword, loading, canSubmit, submitIfReady } =
		useRegisterScreen();

	return (
		<TvSplitLayout brand={<BrandLogo size={tvSize(36)} />}>
			<TvText variant="heading" accessibilityRole="header">
				{t().registerTitle()}
			</TvText>
			<TvTextField
				label={t().registerName()}
				value={username}
				onChangeText={setUsername}
				autoCapitalize="none"
				autoCorrect={false}
				returnKeyType="next"
			/>
			<TvTextField
				label={t().emailLabel()}
				value={email}
				onChangeText={setEmail}
				autoCapitalize="none"
				autoCorrect={false}
				keyboardType="email-address"
				returnKeyType="next"
			/>
			<TvTextField
				label={t().passwordLabel()}
				value={password}
				onChangeText={setPassword}
				secureTextEntry
				textContentType="newPassword"
				returnKeyType="go"
				onSubmitEditing={submitIfReady}
			/>
			<TvText variant="caption">{t().passwordMinHint(REGISTER_PASSWORD_MIN_LENGTH)}</TvText>
			{errorMessage ? (
				<TvText variant="caption" color={tvColors.danger}>
					{errorMessage}
				</TvText>
			) : null}
			<TvButton primary label={t().registerButton()} loading={loading} disabled={loading || !canSubmit} onPress={submitIfReady} />
			<TvButton label={t().backToLoginButton()} onPress={() => router.back()} />
		</TvSplitLayout>
	);
}
