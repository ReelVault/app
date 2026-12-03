import { openURL } from "expo-linking";
import { useRouter } from "expo-router";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import CircleCheck from "lucide-react-native/icons/circle-check";
import Download from "lucide-react-native/icons/download";
import ExternalLink from "lucide-react-native/icons/external-link";
import PackageCheck from "lucide-react-native/icons/package-check";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { updateFailureMessage } from "@/features/app-update/failure-text";
import type { AppRelease } from "@/features/app-update/release";
import { isUpdateAvailable } from "@/features/app-update/release";
import { updatePhaseSize, updateProgressPercent } from "@/features/app-update/update-phase";
import type { UpdatePhase } from "@/features/app-update/update-store";
import { useAppUpdate } from "@/features/app-update/use-app-update";
import { t } from "@/i18n/messages";
import { openInstallSettingsAsync } from "@/lib/android-settings";
import { detach } from "@/lib/detach";
import { TvButton } from "@/tv/ui/tv-button";
import { TvPage } from "@/tv/ui/tv-page";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";

const STATUS_COLUMN_WIDTH = 420;
const STATUS_ICON_SIZE = 44;

function formatDate(value: string | undefined): string | undefined {
	if (value === undefined) return undefined;
	return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

function formatSize(bytes: number | undefined): string | undefined {
	if (bytes === undefined || bytes <= 0) return undefined;
	return t().updatesMegabytes((bytes / (1024 * 1024)).toFixed(1));
}

function progressBytes(phase: UpdatePhase): string | undefined {
	if (phase.status !== "downloading") return undefined;
	return formatSize(phase.totalBytes);
}

function statusTitle(phase: UpdatePhase, available: AppRelease | undefined): string {
	if (phase.status === "ready") return t().updatesInstallReady(phase.release.version);
	if (available !== undefined) return t().updatesAvailableTitle(available.version);
	return t().updatesUpToDate();
}

function statusIcon(phase: UpdatePhase, available: boolean): ReactNode {
	if (phase.status === "ready") return <PackageCheck size={STATUS_ICON_SIZE} color={tvColors.online} />;
	if (phase.status === "error") return <CircleAlert size={STATUS_ICON_SIZE} color={tvColors.danger} />;
	if (available) return <Download size={STATUS_ICON_SIZE} color={tvColors.accent} />;
	return <CircleCheck size={STATUS_ICON_SIZE} color={tvColors.online} />;
}

function StatusCard({
	release,
	phase,
	installedVersion,
}: {
	release: AppRelease | undefined;
	phase: UpdatePhase;
	installedVersion: string;
}): ReactNode {
	const available = release !== undefined && isUpdateAvailable(release, installedVersion) ? release : undefined;
	const percent = updateProgressPercent(phase);
	const totalBytes = updatePhaseSize(phase);

	return (
		<View style={{ gap: 12, padding: 24, borderRadius: tvMetrics.radiusLg, backgroundColor: tvColors.surface }}>
			<View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
				{statusIcon(phase, available !== undefined)}
				<View style={{ flex: 1, gap: 6 }}>
					<TvText variant="heading">{statusTitle(phase, available)}</TvText>
					<TvText variant="caption">{t().updatesInstalledVersion(installedVersion)}</TvText>
					{available?.publishedAt !== undefined ? <TvText variant="caption">{formatDate(available.publishedAt)}</TvText> : null}
					{formatSize(totalBytes) !== undefined ? <TvText variant="caption">{formatSize(totalBytes)}</TvText> : null}
				</View>
			</View>
			{phase.status === "downloading" ? (
				<View style={{ gap: 8 }}>
					<View style={{ height: 6, borderRadius: 3, backgroundColor: tvColors.surfaceElevated, overflow: "hidden" }}>
						<View style={{ height: 6, width: `${percent}%`, backgroundColor: tvColors.accent }} />
					</View>
					<TvText variant="caption">{t().updatesDownloading(Math.round(percent))}</TvText>
					{progressBytes(phase) !== undefined ? <TvText variant="caption">{progressBytes(phase)}</TvText> : null}
				</View>
			) : null}
			{phase.status === "verifying" ? <TvText variant="caption">{t().updatesVerifying()}</TvText> : null}
			{phase.status === "installing" ? <TvText variant="caption">{t().updatesInstalling()}</TvText> : null}
			{phase.status === "error" ? (
				<TvText variant="caption" color={tvColors.danger}>
					{updateFailureMessage(phase.failure)}
				</TvText>
			) : null}
		</View>
	);
}

export default function TvUpdatesScreen() {
	const router = useRouter();
	const { installedVersion, release, phase, isLoading, isError, refetch, download, install, cancelDownload } = useAppUpdate();
	const availableRelease = release !== undefined && isUpdateAvailable(release, installedVersion) ? release : undefined;
	const noteLines = (release?.notes ?? "")
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0);
	const ready = phase.status === "ready";
	const downloading = phase.status === "downloading";
	const busy = phase.status === "downloading" || phase.status === "verifying" || phase.status === "installing";
	const failedInstall = phase.status === "error" && (phase.failure === "install" || phase.failure === "unsupported");

	const renderStatus = () => {
		if (isLoading) return <TvText variant="body">{t().loadingGeneric()}</TvText>;
		if (isError) return <TvText variant="body">{t().updatesError()}</TvText>;
		return <StatusCard release={release} phase={phase} installedVersion={installedVersion} />;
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

	const showFallback = phase.status === "error" && availableRelease?.apkUrl !== undefined;

	return (
		<TvPage title={t().updatesTitle()} onBack={() => router.back()}>
			<View style={{ flex: 1, flexDirection: "row", gap: 40 }}>
				<View style={{ width: STATUS_COLUMN_WIDTH, gap: tvMetrics.rowGap }}>
					{renderStatus()}
					<View style={{ alignItems: "flex-start", gap: 12 }}>
						{downloading ? <TvButton label={t().updatesCancelDownload()} onPress={cancelDownload} /> : null}
						{ready ? <TvButton primary label={t().updateInstall()} icon={PackageCheck} onPress={install} /> : null}
						{!(ready || busy) && availableRelease?.apkUrl !== undefined ? (
							<TvButton
								primary
								label={phase.status === "error" ? t().updatesDownloadAgain() : t().updateDownload()}
								icon={Download}
								onPress={download}
							/>
						) : null}
						{failedInstall ? (
							<TvButton label={t().updatesInstallOpenSettings()} onPress={() => detach(openInstallSettingsAsync())} />
						) : null}
						<TvButton primary={availableRelease === undefined} label={t().updatesCheckAgain()} icon={RefreshCw} onPress={refetch} />
						{release !== undefined ? (
							<TvButton label={t().updatesOpenRelease()} icon={ExternalLink} onPress={() => detach(openURL(release.releaseUrl))} />
						) : null}
						{showFallback ? (
							<>
								<TvButton
									label={t().updatesManualDownload()}
									icon={Download}
									onPress={() => detach(openURL(availableRelease.apkUrl ?? availableRelease.releaseUrl))}
								/>
								<TvText variant="caption">{availableRelease.apkUrl}</TvText>
								<TvText variant="caption">{t().updatesTvInstallHint()}</TvText>
							</>
						) : null}
					</View>
				</View>
				<ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 16, paddingBottom: 24 }}>
					{renderNotes()}
				</ScrollView>
			</View>
		</TvPage>
	);
}
