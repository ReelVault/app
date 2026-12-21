import { StyleSheet } from "react-native";

import { quickConnectExpiryText, useQuickConnect } from "@/common/features/session/use-quick-connect";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { AppTextInput } from "@/platforms/phone/ui/app-text-input";
import { PageBody } from "@/platforms/phone/ui/page-body";
import { Screen } from "@/platforms/phone/ui/screen";
import { typography } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	code: {
		fontSize: typography.title,
		letterSpacing: 8,
		textAlign: "center",
	},
});

export default function QuickConnectScreen() {
	const {
		router,
		mode,
		setMode,
		initiated,
		code,
		setCode,
		initiating,
		redeemLoading,
		localError,
		errorMessage,
		secondsLeft,
		startShow,
		submitCode,
	} = useQuickConnect();

	return (
		<Screen scroll>
			<AppBar title={t().quickConnectTitle()} onBack={() => router.back()} />
			<PageBody>
				{mode === "choice" ? (
					<>
						<AppText variant="body">{t().quickConnectIntro()}</AppText>
						<AppButton label={t().showCodeButton()} loading={initiating} onPress={() => detach(startShow())} />
						<AppButton label={t().scanQrButton()} variant="ghost" onPress={() => router.push("/auth/quick-connect-scan")} />
						<AppButton label={t().enterCodeButton()} variant="ghost" onPress={() => setMode("enter")} />
					</>
				) : null}
				{mode === "show" && initiated ? (
					<>
						<AppText variant="body">{t().showCodeIntro()}</AppText>
						<AppText variant="title" style={styles.code}>
							{initiated.code}
						</AppText>
						<AppText variant="caption">{quickConnectExpiryText(secondsLeft)}</AppText>
						{secondsLeft === 0 ? <AppButton label={t().newCodeButton()} loading={initiating} onPress={() => detach(startShow())} /> : null}
					</>
				) : null}
				{mode === "enter" ? (
					<>
						<AppText variant="body">{t().enterCodeIntro()}</AppText>
						<AppTextInput
							label={t().pairingCodeLabel()}
							value={code}
							onChangeText={setCode}
							autoCapitalize="characters"
							autoCorrect={false}
						/>
						<AppButton label={t().pairButton()} loading={redeemLoading} onPress={() => detach(submitCode())} />
					</>
				) : null}
				{localError ? <AppText variant="error">{localError}</AppText> : null}
				{errorMessage ? <AppText variant="error">{errorMessage}</AppText> : null}
				<AppButton label={t().backToLoginButton()} variant="ghost" onPress={() => router.back()} />
			</PageBody>
		</Screen>
	);
}
