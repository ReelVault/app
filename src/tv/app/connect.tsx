import { useRouter } from "expo-router";
import Server from "lucide-react-native/icons/server";
import { useEffect, useState } from "react";
import { sessionController } from "@/client/runtime";
import { BrandLogo } from "@/components/ui/brand-logo";
import { useLanDiscovery } from "@/features/discovery/use-lan-discovery";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { withBusy } from "@/lib/async";
import { detach } from "@/lib/detach";
import { TvButton } from "@/tv/ui/tv-button";
import { TvSplitLayout } from "@/tv/ui/tv-split-layout";
import { TvText } from "@/tv/ui/tv-text";
import { TvTextField } from "@/tv/ui/tv-text-field";
import { tvColors } from "@/tv/ui/tv-theme";

export default function TvConnectScreen() {
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const connect = useSessionStore((state) => state.connect);
	const [url, setUrl] = useState("");
	const [connecting, setConnecting] = useState(false);
	const discovery = useLanDiscovery();
	const hasSavedServers = sessionController.listServers().length > 0;

	useEffect(() => {
		if (status === "anonymous") router.replace("/auth/login");
		else if (status === "profileRequired") router.replace("/auth/profiles");
		else if (status === "ready") router.replace("/(main)/home");
	}, [status, router]);

	const submit = (): Promise<void> =>
		withBusy(setConnecting, async () => {
			await connect(url);
		});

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
