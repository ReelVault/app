import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { withBusy } from "@/lib/async";
import { detach } from "@/lib/detach";
import { TvButton } from "@/tv/ui/tv-button";
import { TvSplitLayout } from "@/tv/ui/tv-split-layout";
import { TvText } from "@/tv/ui/tv-text";
import { TvTextField } from "@/tv/ui/tv-text-field";
import { tvColors } from "@/tv/ui/tv-theme";

export default function TvRegisterScreen() {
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

	const canSubmit = username.trim().length > 0 && email.trim().length > 0 && password.trim().length > 0 && password.length >= 8;
	const submit = (): Promise<void> =>
		withBusy(setLoading, async () => {
			await register(username, email, password);
		});
	const submitIfReady = (): void => {
		if (canSubmit && !loading) detach(submit());
	};

	return (
		<TvSplitLayout brand={<BrandLogo size={36} />}>
			<TvText variant="heading">{t().registerTitle()}</TvText>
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
				returnKeyType="go"
				onSubmitEditing={submitIfReady}
			/>
			{errorMessage ? (
				<TvText variant="caption" color={tvColors.danger}>
					{errorMessage}
				</TvText>
			) : null}
			<TvButton primary label={t().registerButton()} disabled={loading || !canSubmit} onPress={submitIfReady} />
			<TvButton label={t().backToLoginButton()} onPress={() => router.back()} />
		</TvSplitLayout>
	);
}
