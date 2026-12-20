import { quickConnectExpiryText, useQuickConnect } from "@/common/features/session/use-quick-connect";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { BrandLogo } from "@/common/ui/brand-logo";
import { tvColors, tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvSplitLayout } from "@/platforms/tv/ui/tv-split-layout";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { TvTextField } from "@/platforms/tv/ui/tv-text-field";

export default function TvQuickConnectScreen() {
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
	const submitIfReady = (): void => {
		if (code.trim().length > 0 && !redeemLoading) detach(submitCode());
	};

	return (
		<TvSplitLayout
			brand={
				<>
					<BrandLogo size={tvSize(36)} />
					<TvText variant="body">{t().quickConnectIntro()}</TvText>
				</>
			}
		>
			<TvText variant="heading" accessibilityRole="header">
				{t().quickConnectTitle()}
			</TvText>
			{mode === "choice" ? (
				<>
					<TvButton primary label={t().showCodeButton()} loading={initiating} disabled={initiating} onPress={() => detach(startShow())} />
					<TvButton label={t().enterCodeButton()} onPress={() => setMode("enter")} />
				</>
			) : null}
			{mode === "show" && initiated ? (
				<>
					<TvText variant="body">{t().showCodeIntro()}</TvText>
					<TvText variant="hero" color={tvColors.textPrimary} style={{ textAlign: "center", letterSpacing: 8 }}>
						{initiated.code}
					</TvText>
					<TvText variant="caption">{quickConnectExpiryText(secondsLeft)}</TvText>
					{secondsLeft === 0 ? (
						<TvButton primary label={t().newCodeButton()} loading={initiating} disabled={initiating} onPress={() => detach(startShow())} />
					) : null}
				</>
			) : null}
			{mode === "enter" ? (
				<>
					<TvText variant="body">{t().enterCodeIntro()}</TvText>
					<TvTextField
						label={t().pairingCodeLabel()}
						value={code}
						onChangeText={setCode}
						autoCapitalize="characters"
						autoCorrect={false}
						returnKeyType="done"
						onSubmitEditing={submitIfReady}
					/>
					<TvButton primary label={t().pairButton()} loading={redeemLoading} disabled={redeemLoading} onPress={submitIfReady} />
				</>
			) : null}
			{localError ? (
				<TvText variant="caption" color={tvColors.danger}>
					{localError}
				</TvText>
			) : null}
			{errorMessage ? (
				<TvText variant="caption" color={tvColors.danger}>
					{errorMessage}
				</TvText>
			) : null}
			<TvButton label={t().backToLoginButton()} onPress={() => router.back()} />
		</TvSplitLayout>
	);
}
