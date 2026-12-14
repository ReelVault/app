import { useRouter } from "expo-router";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import CircleCheck from "lucide-react-native/icons/circle-check";
import Download from "lucide-react-native/icons/download";
import ExternalLink from "lucide-react-native/icons/external-link";
import PackageCheck from "lucide-react-native/icons/package-check";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import Smartphone from "lucide-react-native/icons/smartphone";
import type { ReactNode } from "react";
import { ActivityIndicator, Platform, StyleSheet, View } from "react-native";
import type { AppRelease } from "@/common/features/app-update/release";
import type { UpdateActionModel, UpdateStatusKind } from "@/common/features/app-update/update-display";
import { updateActionModel, updateStatusCardModel } from "@/common/features/app-update/update-display";
import type { UpdatePhase } from "@/common/features/app-update/update-store";
import { useAppUpdate } from "@/common/features/app-update/use-app-update";
import { t } from "@/common/i18n/messages";
import { openInstallSettingsAsync } from "@/common/lib/android-settings";
import { detach } from "@/common/lib/detach";
import { openExternalUrl } from "@/common/lib/open-external";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { ProgressBar } from "@/platforms/phone/ui/progress-bar";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Row } from "@/platforms/phone/ui/row";
import { Screen } from "@/platforms/phone/ui/screen";
import { Stack } from "@/platforms/phone/ui/stack";
import { StateView } from "@/platforms/phone/ui/state-view";
import { iconSize, layout, radius, spacing } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	content: {
		paddingBottom: spacing.xxl,
	},
	card: {
		gap: spacing.md,
		padding: spacing.lg,
		borderRadius: radius.lg,
	},
	statusText: {
		flex: 1,
		gap: spacing.xs,
	},
	actions: {
		gap: spacing.sm,
	},
	loading: {
		paddingVertical: spacing.xxl,
	},
	progress: {
		gap: spacing.xs,
	},
});

function UpdateStatusIcon({ kind }: { kind: UpdateStatusKind }): ReactNode {
	const { colors } = useTheme();
	if (kind === "install-ready") return <PackageCheck size={iconSize.xl} color={colors.online} />;
	if (kind === "failed") return <CircleAlert size={iconSize.xl} color={colors.danger} />;
	if (kind === "update-available") return <Download size={iconSize.xl} color={colors.accent} />;
	return <CircleCheck size={iconSize.xl} color={colors.online} />;
}

function UpdateStatusCard({
	release,
	phase,
	installedVersion,
}: {
	release: AppRelease | undefined;
	phase: UpdatePhase;
	installedVersion: string;
}): ReactNode {
	const { colors } = useTheme();
	const card = updateStatusCardModel(release, installedVersion, phase);

	return (
		<View style={[styles.card, { backgroundColor: colors.surface }]}>
			<Row gap="md" align="center">
				<UpdateStatusIcon kind={card.statusKind} />
				<Stack gap="xs" style={styles.statusText}>
					<AppText variant="heading">{card.title}</AppText>
					<AppText variant="caption">{t().updatesInstalledVersion(installedVersion)}</AppText>
					{card.publishedAtLabel !== undefined ? <AppText variant="caption">{card.publishedAtLabel}</AppText> : null}
					{card.sizeLabel !== undefined ? <AppText variant="caption">{card.sizeLabel}</AppText> : null}
				</Stack>
			</Row>
			{card.isDownloading ? (
				<Stack gap="xs" style={styles.progress}>
					<ProgressBar percent={card.percent} height={layout.progressHeight} />
					<AppText variant="caption">{t().updatesDownloading(Math.round(card.percent))}</AppText>
					{card.downloadingSizeLabel !== undefined ? <AppText variant="caption">{card.downloadingSizeLabel}</AppText> : null}
				</Stack>
			) : null}
			{card.isVerifying ? <AppText variant="caption">{t().updatesVerifying()}</AppText> : null}
			{card.isInstalling ? <AppText variant="caption">{t().updatesInstalling()}</AppText> : null}
			{card.failureMessage !== undefined ? <AppText variant="error">{card.failureMessage}</AppText> : null}
			{card.showNoApkNote ? <AppText variant="caption">{t().updatesNoApk()}</AppText> : null}
		</View>
	);
}

function UpdateChangelog({ release }: { release: AppRelease | undefined }): ReactNode {
	const { colors } = useTheme();
	if (release === undefined) return null;
	return (
		<Stack gap="sm">
			<AppText variant="label" color={colors.textMuted}>
				{t().updatesChangelog()}
			</AppText>
			<AppText variant="body">{release.notes.length > 0 ? release.notes : t().updatesNoChangelog()}</AppText>
		</Stack>
	);
}

function PrimaryUpdateAction({
	model,
	onDownload,
	onInstall,
	onCancel,
}: {
	model: UpdateActionModel;
	onDownload: () => void;
	onInstall: () => void;
	onCancel: () => void;
}): ReactNode {
	const { colors } = useTheme();
	if (model.primaryAction === "cancel-download") {
		return <AppButton label={t().updatesCancelDownload()} variant="tonal" onPress={onCancel} />;
	}
	if (model.primaryAction === "install") {
		return <AppButton label={t().updateInstall()} icon={<PackageCheck size={iconSize.md} color={colors.onAccent} />} onPress={onInstall} />;
	}
	if (model.primaryAction === "download") {
		return (
			<AppButton
				label={model.downloadAgain ? t().updatesDownloadAgain() : t().updateDownload()}
				icon={<Download size={iconSize.md} color={colors.onAccent} />}
				onPress={onDownload}
			/>
		);
	}
	return null;
}

function FailureUpdateActions({ model }: { model: UpdateActionModel }): ReactNode {
	const { colors } = useTheme();
	const { manualApkUrl } = model;
	return (
		<>
			{model.failedInstall ? (
				<AppButton label={t().updatesInstallOpenSettings()} variant="tonal" onPress={() => detach(openInstallSettingsAsync())} />
			) : null}
			{manualApkUrl !== undefined ? (
				<AppButton
					label={t().updatesManualDownload()}
					variant="ghost"
					icon={<ExternalLink size={iconSize.md} color={colors.textPrimary} />}
					onPress={() => detach(openExternalUrl(manualApkUrl))}
				/>
			) : null}
		</>
	);
}

function ReleaseUpdateActions({
	release,
	prominent,
	onCheckAgain,
}: {
	release: AppRelease | undefined;
	prominent: boolean;
	onCheckAgain: () => void;
}): ReactNode {
	const { colors } = useTheme();
	return (
		<>
			<AppButton
				label={t().updatesCheckAgain()}
				variant={prominent ? "ghost" : "tonal"}
				icon={<RefreshCw size={iconSize.md} color={colors.textPrimary} />}
				onPress={onCheckAgain}
			/>
			{release !== undefined ? (
				<AppButton
					label={t().updatesOpenRelease()}
					variant="ghost"
					icon={<ExternalLink size={iconSize.md} color={colors.textPrimary} />}
					onPress={() => detach(openExternalUrl(release.releaseUrl))}
				/>
			) : null}
		</>
	);
}

function UpdateActions({
	release,
	installedVersion,
	phase,
	onDownload,
	onInstall,
	onCancel,
	onCheckAgain,
}: {
	release: AppRelease | undefined;
	installedVersion: string;
	phase: UpdatePhase;
	onDownload: () => void;
	onInstall: () => void;
	onCancel: () => void;
	onCheckAgain: () => void;
}): ReactNode {
	const model = updateActionModel(release, installedVersion, phase);
	return (
		<View style={styles.actions}>
			<PrimaryUpdateAction model={model} onDownload={onDownload} onInstall={onInstall} onCancel={onCancel} />
			<FailureUpdateActions model={model} />
			<ReleaseUpdateActions release={release} prominent={model.ready || model.downloadable} onCheckAgain={onCheckAgain} />
		</View>
	);
}

function UpdateContent({
	installedVersion,
	release,
	phase,
	isLoading,
	isError,
	refetch,
	download,
	install,
	cancelDownload,
}: {
	installedVersion: string;
	release: AppRelease | undefined;
	phase: UpdatePhase;
	isLoading: boolean;
	isError: boolean;
	refetch: () => void;
	download: () => void;
	install: () => void;
	cancelDownload: () => void;
}): ReactNode {
	const { colors } = useTheme();
	return (
		<QueryState
			loading={isLoading}
			failed={isError && release === undefined}
			onRetry={refetch}
			retryLabel={t().updatesCheckAgain()}
			errorTitle={t().updatesError()}
			errorMessage=""
			empty={false}
			icon={CircleAlert}
			emptyTitle=""
			skeleton={
				<View style={styles.loading}>
					<ActivityIndicator color={colors.accent} />
				</View>
			}
		>
			<Stack gap="lg" style={styles.content}>
				<UpdateStatusCard release={release} phase={phase} installedVersion={installedVersion} />
				{staleErrorVisible({ queryFailed: isError, hasData: release !== undefined }) ? (
					<AppText variant="error">{t().updatesError()}</AppText>
				) : null}
				<UpdateChangelog release={release} />
				<UpdateActions
					release={release}
					installedVersion={installedVersion}
					phase={phase}
					onDownload={download}
					onInstall={install}
					onCancel={cancelDownload}
					onCheckAgain={refetch}
				/>
			</Stack>
		</QueryState>
	);
}

export default function UpdatesScreen(): ReactNode {
	const router = useRouter();
	const update = useAppUpdate();

	if (Platform.OS !== "android") {
		return (
			<Screen>
				<AppBar title={t().updatesTitle()} onBack={() => router.back()} />
				<StateView icon={Smartphone} title={t().updatesTitle()} message={t().updatesAndroidOnly()} />
			</Screen>
		);
	}

	return (
		<Screen scroll>
			<AppBar title={t().updatesTitle()} onBack={() => router.back()} />
			<UpdateContent
				installedVersion={update.installedVersion}
				release={update.release}
				phase={update.phase}
				isLoading={update.isLoading}
				isError={update.isError}
				refetch={update.refetch}
				download={update.download}
				install={update.install}
				cancelDownload={update.cancelDownload}
			/>
		</Screen>
	);
}
