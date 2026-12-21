import Download from "lucide-react-native/icons/download";
import Server from "lucide-react-native/icons/server";
import Smartphone from "lucide-react-native/icons/smartphone";
import { View } from "react-native";

import { useLoginScreen } from "@/common/features/session/use-login-screen";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { serverHost } from "@/common/lib/server-url";
import { BrandLogo } from "@/common/ui/brand-logo";
import { tvColors, tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvListRow } from "@/platforms/tv/ui/tv-list-row";
import { TvSplitLayout } from "@/platforms/tv/ui/tv-split-layout";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { TvTextField } from "@/platforms/tv/ui/tv-text-field";

export default function TvLoginScreen() {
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
		submitIfReady,
		connectServer,
	} = useLoginScreen();
	let activeServerWarning: string | undefined;
	if (activeServerInsecure) activeServerWarning = t().serversInsecureWarning();
	else if (activeServerCleartext) activeServerWarning = t().connectInsecureWarning();
	const errorLine =
		errorMessage && !serverVisible ? (
			<TvText variant="caption" color={tvColors.danger}>
				{errorMessage}
			</TvText>
		) : null;

	return (
		<TvSplitLayout
			brand={
				<>
					<BrandLogo size={tvSize(36)} />
					<View style={{ gap: 12 }}>
						{totpRequired ? null : (
							<TvListRow icon={Smartphone} label={t().quickConnectButton()} onPress={() => router.push("/auth/quick-connect")} />
						)}
						<TvListRow
							icon={Server}
							label={t().currentServerLabel()}
							value={serverHost(activeServerUrl)}
							selected={serverVisible}
							onPress={() => setServerVisible((visible) => !visible)}
						/>
						{activeServerWarning !== undefined ? (
							<TvText variant="caption" color={tvColors.warning}>
								{activeServerWarning}
							</TvText>
						) : null}
						{serverVisible ? (
							<View style={{ gap: 12 }}>
								<TvTextField
									label={t().serverAddressLabel()}
									value={serverUrl}
									onChangeText={setServerUrl}
									autoCapitalize="none"
									autoCorrect={false}
									keyboardType="url"
									returnKeyType="go"
									onSubmitEditing={() => detach(connectServer())}
								/>
								{insecureHttp ? (
									<TvText variant="caption" color={tvColors.warning}>
										{t().connectInsecureWarning()}
									</TvText>
								) : null}
								<TvButton
									primary
									label={t().connectButton()}
									loading={serverConnecting}
									disabled={serverConnecting}
									onPress={() => detach(connectServer())}
								/>
								{errorMessage ? (
									<TvText variant="caption" color={tvColors.danger}>
										{errorMessage}
									</TvText>
								) : null}
							</View>
						) : null}
						<TvListRow icon={Download} label={t().updatesEntry()} onPress={() => router.push("/updates")} />
					</View>
				</>
			}
		>
			<TvText variant="heading" accessibilityRole="header">
				{t().loginTitle()}
			</TvText>
			{totpRequired ? (
				<>
					<TvText variant="body">{t().totpPrompt()}</TvText>
					<TvTextField
						label={t().totpLabel()}
						value={totp}
						onChangeText={setTotp}
						keyboardType="number-pad"
						maxLength={8}
						autoComplete="one-time-code"
						returnKeyType="go"
						onSubmitEditing={submitIfReady}
					/>
				</>
			) : (
				<>
					<TvTextField
						label={t().emailLabel()}
						value={email}
						onChangeText={setEmail}
						autoCapitalize="none"
						autoCorrect={false}
						keyboardType="email-address"
						textContentType="emailAddress"
						returnKeyType="next"
					/>
					<TvTextField
						label={t().passwordLabel()}
						value={password}
						onChangeText={setPassword}
						secureTextEntry
						textContentType="password"
						returnKeyType="go"
						onSubmitEditing={submitIfReady}
					/>
				</>
			)}
			{errorLine}
			<TvButton
				primary
				label={totpRequired ? t().verifyButton() : t().loginButton()}
				loading={loading}
				disabled={loading || !canSubmit}
				onPress={submitIfReady}
			/>
			{totpRequired ? null : (
				<View style={{ gap: 8, alignItems: "flex-start" }}>
					<TvText variant="caption">{t().loginNoAccount()}</TvText>
					<TvButton label={t().registerLink()} onPress={() => router.push("/auth/register")} />
				</View>
			)}
		</TvSplitLayout>
	);
}
