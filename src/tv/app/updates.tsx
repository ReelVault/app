import { useRouter } from "expo-router";
import CircleCheck from "lucide-react-native/icons/circle-check";
import Download from "lucide-react-native/icons/download";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import { Linking, ScrollView, View } from "react-native";
import { isUpdateAvailable } from "@/features/app-update/release";
import { useAppUpdate } from "@/features/app-update/use-app-update";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { TvButton } from "@/tv/ui/tv-button";
import { TvPage } from "@/tv/ui/tv-page";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";

const STATUS_COLUMN_WIDTH = 380;
const STATUS_ICON_SIZE = 44;

export default function TvUpdatesScreen() {
	const router = useRouter();
	const { installedVersion, release, isLoading, isError, refetch } = useAppUpdate();
	const availableRelease = release !== undefined && isUpdateAvailable(release, installedVersion) ? release : undefined;
	const publishedLabel =
		release?.publishedAt === undefined
			? undefined
			: new Date(release.publishedAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
	const noteLines = (release?.notes ?? "")
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0);

	const renderStatus = () => {
		if (isLoading) return <TvText variant="body">{t().loadingGeneric()}</TvText>;
		if (isError) return <TvText variant="body">{t().updatesError()}</TvText>;
		const available = availableRelease !== undefined;
		return (
			<View style={{ gap: 12 }}>
				{available ? (
					<Download size={STATUS_ICON_SIZE} color={tvColors.accent} />
				) : (
					<CircleCheck size={STATUS_ICON_SIZE} color={tvColors.online} />
				)}
				<TvText variant="heading">
					{availableRelease !== undefined ? t().updatesAvailableTitle(availableRelease.version) : t().updatesUpToDate()}
				</TvText>
				<TvText variant="caption">{t().updatesInstalledVersion(installedVersion)}</TvText>
				{publishedLabel !== undefined ? <TvText variant="caption">{publishedLabel}</TvText> : null}
			</View>
		);
	};

	const renderNotes = () => {
		if (release === undefined) return null;
		return (
			<View style={{ gap: 10 }}>
				<TvText variant="heading">{t().updatesChangelog()}</TvText>
				{noteLines.length > 0 ? (
					noteLines.map((line) => (
						<TvText key={line} variant="body" color={tvColors.textPrimary}>
							{line}
						</TvText>
					))
				) : (
					<TvText variant="body">{t().updatesNoChangelog()}</TvText>
				)}
			</View>
		);
	};

	return (
		<TvPage title={t().updatesTitle()} onBack={() => router.back()}>
			<View style={{ flex: 1, flexDirection: "row", gap: 40 }}>
				<View style={{ width: STATUS_COLUMN_WIDTH, gap: tvMetrics.rowGap }}>
					<View
						style={{
							gap: 12,
							padding: 24,
							borderRadius: tvMetrics.radiusLg,
							backgroundColor: tvColors.surface,
						}}
					>
						{renderStatus()}
					</View>
					<View style={{ alignItems: "flex-start", gap: 12 }}>
						{availableRelease?.apkUrl !== undefined ? (
							<>
								<TvButton
									primary
									label={t().updateDownload()}
									icon={Download}
									onPress={() => detach(Linking.openURL(availableRelease.apkUrl ?? availableRelease.releaseUrl))}
								/>
								<TvText variant="caption">{availableRelease.apkUrl}</TvText>
								<TvText variant="caption">{t().updatesTvInstallHint()}</TvText>
							</>
						) : null}
						<TvButton primary={availableRelease === undefined} label={t().updatesCheckAgain()} icon={RefreshCw} onPress={refetch} />
					</View>
				</View>
				<ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 16, paddingBottom: 24 }}>
					{renderNotes()}
				</ScrollView>
			</View>
		</TvPage>
	);
}
