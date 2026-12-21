import CircleAlert from "lucide-react-native/icons/circle-alert";
import CircleCheck from "lucide-react-native/icons/circle-check";
import Download from "lucide-react-native/icons/download";
import ExternalLink from "lucide-react-native/icons/external-link";
import PackageCheck from "lucide-react-native/icons/package-check";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";

import type { AppRelease } from "@/common/features/app-update/release";
import type { UpdateActionModel, UpdateStatusKind } from "@/common/features/app-update/update-display";
import { releaseNoteLines, updateActionModel, updateStatusCardModel } from "@/common/features/app-update/update-display";
import type { UpdatePhase } from "@/common/features/app-update/update-store";
import { useAppUpdate } from "@/common/features/app-update/use-app-update";
import { t } from "@/common/i18n/messages";
import { openInstallSettingsAsync } from "@/common/lib/android-settings";
import { detach } from "@/common/lib/detach";
import { openExternalUrl } from "@/common/lib/open-external";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { tvBleed, tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvAutoFocus } from "@/platforms/tv/ui/tv-focus-region";
import { TvPage } from "@/platforms/tv/ui/tv-page";
import { TvText } from "@/platforms/tv/ui/tv-text";

const STATUS_COLUMN_WIDTH = tvSize(420);
const STATUS_ICON_SIZE = tvSize(44);

function statusIcon(kind: UpdateStatusKind): ReactNode {
	if (kind === "install-ready") return <PackageCheck size={STATUS_ICON_SIZE} color={tvColors.online} />;
	if (kind === "failed") return <CircleAlert size={STATUS_ICON_SIZE} color={tvColors.danger} />;
	if (kind === "update-available") return <Download size={STATUS_ICON_SIZE} color={tvColors.accent} />;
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
	const card = updateStatusCardModel(release, installedVersion, phase);

	return (
		<View style={{ gap: 12, padding: 24, borderRadius: tvMetrics.radiusLg, backgroundColor: tvColors.surface }}>
			<View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
				{statusIcon(card.statusKind)}
				<View style={{ flex: 1, gap: 6 }}>
					<TvText variant="heading">{card.title}</TvText>
					<TvText variant="caption">{t().updatesInstalledVersion(installedVersion)}</TvText>
					{card.publishedAtLabel !== undefined ? <TvText variant="caption">{card.publishedAtLabel}</TvText> : null}
					{card.sizeLabel !== undefined ? <TvText variant="caption">{card.sizeLabel}</TvText> : null}
				</View>
			</View>
			{card.isDownloading ? (
				<View style={{ gap: 8 }}>
					<View style={{ height: 6, borderRadius: 3, backgroundColor: tvColors.surfaceElevated, overflow: "hidden" }}>
						<View style={{ height: 6, width: `${card.percent}%`, backgroundColor: tvColors.accent }} />
					</View>
					<TvText variant="caption">{t().updatesDownloading(Math.round(card.percent))}</TvText>
					{card.downloadingSizeLabel !== undefined ? <TvText variant="caption">{card.downloadingSizeLabel}</TvText> : null}
				</View>
			) : null}
			{card.isVerifying ? <TvText variant="caption">{t().updatesVerifying()}</TvText> : null}
			{card.isInstalling ? <TvText variant="caption">{t().updatesInstalling()}</TvText> : null}
			{card.failureMessage !== undefined ? (
				<TvText variant="caption" color={tvColors.danger}>
					{card.failureMessage}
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
	if (isError && release === undefined) return <TvText variant="body">{t().updatesError()}</TvText>;
	return (
		<View style={{ gap: 12 }}>
			<StatusCard release={release} phase={phase} installedVersion={installedVersion} />
			{staleErrorVisible({ queryFailed: isError, hasData: release !== undefined }) ? (
				<TvText variant="caption" color={tvColors.danger}>
					{t().updatesError()}
				</TvText>
			) : null}
		</View>
	);
}

function ReleaseNotes({ release }: { release: AppRelease | undefined }): ReactNode {
	if (release === undefined) return null;
	// Identical note lines are possible, so the key is the line plus its occurrence count - stable and unique without the array index.
	const occurrences = new Map<string, number>();
	const noteEntries = releaseNoteLines(release.notes).map((line) => {
		const occurrence = (occurrences.get(line) ?? 0) + 1;
		occurrences.set(line, occurrence);

		return { key: `${line}#${occurrence}`, line };
	});
	return (
		<View style={{ gap: 10 }}>
			<TvText variant="heading">{t().updatesChangelog()}</TvText>
			{noteEntries.length > 0 ? (
				noteEntries.map(({ key, line }) => (
					<TvText key={key} variant="body" color={tvColors.textPrimary}>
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
	model,
	onCancel,
	onInstall,
	onDownload,
}: {
	model: UpdateActionModel;
	onCancel: () => void;
	onInstall: () => void;
	onDownload: () => void;
}): ReactNode {
	if (model.primaryAction === "cancel-download") return <TvButton label={t().updatesCancelDownload()} onPress={onCancel} />;
	if (model.primaryAction === "install") return <TvButton primary label={t().updateInstall()} icon={PackageCheck} onPress={onInstall} />;
	if (model.primaryAction === "download") {
		return (
			<TvButton
				primary
				label={model.downloadAgain ? t().updatesDownloadAgain() : t().updateDownload()}
				icon={Download}
				onPress={onDownload}
			/>
		);
	}
	return null;
}

function ManualFallback({ release }: { release: AppRelease }): ReactNode {
	return (
		<>
			<TvButton
				label={t().updatesManualDownload()}
				icon={Download}
				onPress={() => detach(openExternalUrl(release.apkUrl ?? release.releaseUrl))}
			/>
			<TvText variant="caption">{release.apkUrl}</TvText>
			<TvText variant="caption">{t().updatesTvInstallHint()}</TvText>
		</>
	);
}

function UpdateActions({
	release,
	installedVersion,
	phase,
	onRefetch,
	onCancel,
	onInstall,
	onDownload,
}: {
	release: AppRelease | undefined;
	installedVersion: string;
	phase: UpdatePhase;
	onRefetch: () => void;
	onCancel: () => void;
	onInstall: () => void;
	onDownload: () => void;
}): ReactNode {
	const model = updateActionModel(release, installedVersion, phase);
	const { availableManualRelease } = model;
	return (
		<View style={{ alignItems: "flex-start", gap: 12 }}>
			{model.primaryAction === "none" ? null : (
				<TvAutoFocus initial={model.primaryAction === "download"} active={model.primaryAction === "install"}>
					<PrimaryAction model={model} onCancel={onCancel} onInstall={onInstall} onDownload={onDownload} />
				</TvAutoFocus>
			)}
			{model.failedInstall ? (
				<TvButton label={t().updatesInstallOpenSettings()} onPress={() => detach(openInstallSettingsAsync())} />
			) : null}
			<TvButton primary={model.availableRelease === undefined} label={t().updatesCheckAgain()} icon={RefreshCw} onPress={onRefetch} />
			{release !== undefined ? (
				<TvButton label={t().updatesOpenRelease()} icon={ExternalLink} onPress={() => detach(openExternalUrl(release.releaseUrl))} />
			) : null}
			{availableManualRelease !== undefined ? <ManualFallback release={availableManualRelease} /> : null}
		</View>
	);
}

export default function TvUpdatesScreen() {
	const { installedVersion, release, phase, isLoading, isError, refetch, download, install, cancelDownload } = useAppUpdate();

	return (
		<TvPage title={t().updatesTitle()}>
			<View style={{ flex: 1, flexDirection: "row", gap: 40 }}>
				<View style={{ width: STATUS_COLUMN_WIDTH, gap: tvMetrics.rowGap }}>
					<UpdateStatus isLoading={isLoading} isError={isError} release={release} phase={phase} installedVersion={installedVersion} />
					<UpdateActions
						release={release}
						installedVersion={installedVersion}
						phase={phase}
						onRefetch={refetch}
						onCancel={cancelDownload}
						onInstall={install}
						onDownload={download}
					/>
				</View>
				<ScrollView style={[{ flex: 1 }, tvBleed.outer]} contentContainerStyle={[tvBleed.inner, { gap: 16, paddingBottom: 24 }]}>
					<ReleaseNotes release={release} />
				</ScrollView>
			</View>
		</TvPage>
	);
}
