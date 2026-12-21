import Server from "lucide-react-native/icons/server";

import { useConnectScreen } from "@/common/features/session/use-connect-screen";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { BrandLogo } from "@/common/ui/brand-logo";
import { tvColors, tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvSplitLayout } from "@/platforms/tv/ui/tv-split-layout";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { TvTextField } from "@/platforms/tv/ui/tv-text-field";

export default function TvConnectScreen() {
	const { router, status, errorMessage, url, setUrl, insecureHttp, connecting, canSubmit, discovery, hasSavedServers, submit } =
		useConnectScreen();

	return (
		<TvSplitLayout
			brand={
				<>
					<BrandLogo size={tvSize(36)} />
					<TvText variant="body">{t().connectSubtitle()}</TvText>
				</>
			}
		>
			{status === "setupRequired" ? (
				<TvText variant="caption" color={tvColors.warning}>
					{t().setupRequiredNotice()}
				</TvText>
			) : null}
			<TvTextField
				label={t().serverAddressLabel()}
				value={url}
				onChangeText={setUrl}
				autoCapitalize="none"
				autoCorrect={false}
				keyboardType="url"
				placeholder="http://192.168.1.10:3030"
				returnKeyType="go"
				onSubmitEditing={() => detach(submit())}
			/>
			{insecureHttp ? (
				<TvText variant="caption" color={tvColors.warning}>
					{t().connectInsecureWarning()}
				</TvText>
			) : null}
			{errorMessage ? (
				<TvText variant="caption" color={tvColors.danger}>
					{errorMessage}
				</TvText>
			) : null}
			<TvButton primary label={t().connectButton()} disabled={connecting || !canSubmit} onPress={() => detach(submit())} />
			{discovery.available ? (
				<>
					<TvButton label={t().discoveryScan()} disabled={discovery.scanning} onPress={() => detach(discovery.scan())} />
					{discovery.servers.map((server) => (
						<TvButton key={server.id} label={server.name ?? server.url} onPress={() => setUrl(server.url)} />
					))}
					{discovery.failed && !discovery.scanning ? <TvText variant="caption">{t().discoveryFailed()}</TvText> : null}
					{discovery.scanned && !discovery.scanning && discovery.servers.length === 0 ? (
						<TvText variant="caption">{t().discoveryNone()}</TvText>
					) : null}
				</>
			) : null}
			{hasSavedServers ? <TvButton label={t().sessionExpiredServers()} icon={Server} onPress={() => router.push("/servers")} /> : null}
		</TvSplitLayout>
	);
}
