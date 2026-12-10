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
import { availableReleaseFor, formatUpdateDate, formatUpdateSize, updateStatusTitle } from "@/features/app-update/update-display";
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

function progressBytes(phase: UpdatePhase): string | undefined {
	if (phase.status !== "downloading") return undefined;
	return formatUpdateSize(phase.totalBytes);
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
	const available = availableReleaseFor(release, installedVersion);
	const percent = updateProgressPercent(phase);
	const totalBytes = updatePhaseSize(phase);

	return (
		<View style={{ gap: 12, padding: 24, borderRadius: tvMetrics.radiusLg, backgroundColor: tvColors.surface }}>
			<View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
				{statusIcon(phase, available !== undefined)}
				<View style={{ flex: 1, gap: 6 }}>
					<TvText variant="heading">{updateStatusTitle(phase, available)}</TvText>
					<TvText variant="caption">{t().updatesInstalledVersion(installedVersion)}</TvText>
					{available?.publishedAt !== undefined ? <TvText variant="caption">{formatUpdateDate(available.publishedAt)}</TvText> : null}
					{formatUpdateSize(totalBytes) !== undefined ? <TvText variant="caption">{formatUpdateSize(totalBytes)}</TvText> : null}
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

function UpdateStatus({
	isLoading,
	isError,
	release,
	phase,
	installedVersion,
}: {
	isLoading: boolean;
	isError: boolean;
	release: AppRelease | undefined;
	phase: UpdatePhase;
	installedVersion: string;
}): ReactNode {
	if (isLoading) return <TvText variant="body">{t().loadingGeneric()}</TvText>;
	if (isError) return <TvText variant="body">{t().updatesError()}</TvText>;
	return <StatusCard release={release} phase={phase} installedVersion={installedVersion} />;
}

function ReleaseNotes({ release }: { release: AppRelease | undefined }): ReactNode {
	if (release === undefined) return null;
	const noteLines = release.notes
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0);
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
}

function PrimaryAction({
	phase,
	downloadable,
	onCancel,
	onInstall,
	onDownload,
}: {
	phase: UpdatePhase;
	downloadable: boolean;
	onCancel: () => void;
	onInstall: () => void;
	onDownload: () => void;
}): ReactNode {
	if (phase.status === "downloading") return <TvButton label={t().updatesCancelDownload()} onPress={onCancel} />;
	if (phase.status === "ready") return <TvButton primary label={t().updateInstall()} icon={PackageCheck} onPress={onInstall} />;
	if (!downloadable || phase.status === "verifying" || phase.status === "installing") return null;
	return (
		<TvButton
			primary
			label={phase.status === "error" ? t().updatesDownloadAgain() : t().updateDownload()}
			icon={Download}
			onPress={onDownload}
		/>
	);
}

function ManualFallback({ release }: { release: AppRelease }): ReactNode {
	return (
		<>
			<TvButton label={t().updatesManualDownload()} icon={Download} onPress={() => detach(openURL(release.apkUrl ?? release.releaseUrl))} />
			<TvText variant="caption">{release.apkUrl}</TvText>
			<TvText variant="caption">{t().updatesTvInstallHint()}</TvText>
		</>
	);
}

function UpdateActions({
	release,
	availableRelease,
	phase,
	onRefetch,
	onCancel,
	onInstall,
	onDownload,
}: {
	release: AppRelease | undefined;
	availableRelease: AppRelease | undefined;
	phase: UpdatePhase;
	onRefetch: () => void;
	onCancel: () => void;
	onInstall: () => void;
	onDownload: () => void;
}): ReactNode {
	const failedInstall = phase.status === "error" && (phase.failure === "install" || phase.failure === "unsupported");
	return (
		<View style={{ alignItems: "flex-start", gap: 12 }}>
			<PrimaryAction
				phase={phase}
				downloadable={availableRelease?.apkUrl !== undefined}
				onCancel={onCancel}
				onInstall={onInstall}
				onDownload={onDownload}
			/>
			{failedInstall ? <TvButton label={t().updatesInstallOpenSettings()} onPress={() => detach(openInstallSettingsAsync())} /> : null}
			<TvButton primary={availableRelease === undefined} label={t().updatesCheckAgain()} icon={RefreshCw} onPress={onRefetch} />
			{release !== undefined ? (
				<TvButton label={t().updatesOpenRelease()} icon={ExternalLink} onPress={() => detach(openURL(release.releaseUrl))} />
			) : null}
			{phase.status === "error" && availableRelease?.apkUrl !== undefined ? <ManualFallback release={availableRelease} /> : null}
		</View>
	);
}

export default function TvUpdatesScreen() {
	const router = useRouter();
	const { installedVersion, release, phase, isLoading, isError, refetch, download, install, cancelDownload } = useAppUpdate();
	const availableRelease = availableReleaseFor(release, installedVersion);

	return (
		<TvPage title={t().updatesTitle()} onBack={() => router.back()}>
			<View style={{ flex: 1, flexDirection: "row", gap: 40 }}>
				<View style={{ width: STATUS_COLUMN_WIDTH, gap: tvMetrics.rowGap }}>
					<UpdateStatus isLoading={isLoading} isError={isError} release={release} phase={phase} installedVersion={installedVersion} />
					<UpdateActions
						release={release}
						availableRelease={availableRelease}
						phase={phase}
						onRefetch={refetch}
						onCancel={cancelDownload}
						onInstall={install}
						onDownload={download}
					/>
				</View>
				<ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 16, paddingBottom: 24 }}>
					<ReleaseNotes release={release} />
				</ScrollView>
			</View>
		</TvPage>
	);
}
