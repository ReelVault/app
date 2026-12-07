import Server from "lucide-react-native/icons/server";
import { BrandLogo } from "@/components/ui/brand-logo";
import { useConnectScreen } from "@/features/session/use-connect-screen";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { TvButton } from "@/tv/ui/tv-button";
import { TvSplitLayout } from "@/tv/ui/tv-split-layout";
import { TvText } from "@/tv/ui/tv-text";
import { TvTextField } from "@/tv/ui/tv-text-field";
import { tvColors } from "@/tv/ui/tv-theme";

export default function TvConnectScreen() {
	const { router, status, errorMessage, url, setUrl, connecting, discovery, hasSavedServers, submit } = useConnectScreen();

	return (
		<TvSplitLayout
			brand={
				<>
					<BrandLogo size={36} />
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
			{errorMessage ? (
				<TvText variant="caption" color={tvColors.danger}>
					{errorMessage}
				</TvText>
			) : null}
			<TvButton primary label={t().connectButton()} disabled={connecting} onPress={() => detach(submit())} />
			{discovery.available ? (
				<>
					<TvButton label={t().discoveryScan()} disabled={discovery.scanning} onPress={() => detach(discovery.scan())} />
					{discovery.servers.map((server) => (
						<TvButton key={server.id} label={server.url} onPress={() => setUrl(server.url)} />
					))}
					{discovery.scanned && !discovery.scanning && discovery.servers.length === 0 ? (
						<TvText variant="caption">{t().discoveryNone()}</TvText>
					) : null}
				</>
			) : null}
			{hasSavedServers ? <TvButton label={t().sessionExpiredServers()} icon={Server} onPress={() => router.push("/servers")} /> : null}
		</TvSplitLayout>
	);
}
