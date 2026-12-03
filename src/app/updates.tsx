import { openURL } from "expo-linking";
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
import { AppBar } from "@/components/ui/app-bar";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { ProgressBar } from "@/components/ui/progress-bar";
import { QueryState } from "@/components/ui/query-state";
import { Row } from "@/components/ui/row";
import { Screen } from "@/components/ui/screen";
import { Stack } from "@/components/ui/stack";
import { StateView } from "@/components/ui/state-view";
import { updateFailureMessage } from "@/features/app-update/failure-text";
import type { AppRelease } from "@/features/app-update/release";
import { isUpdateAvailable } from "@/features/app-update/release";
import { updatePhaseSize, updateProgressPercent } from "@/features/app-update/update-phase";
import type { UpdatePhase } from "@/features/app-update/update-store";
import { useAppUpdate } from "@/features/app-update/use-app-update";
import { t } from "@/i18n/messages";
import { openInstallSettingsAsync } from "@/lib/android-settings";
import { detach } from "@/lib/detach";
import { iconSize, layout, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const styles = StyleSheet.create({
	content: {
		paddingHorizontal: layout.screenX,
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

function formatDate(value: string | undefined): string | undefined {
	if (value === undefined) return undefined;
	return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

function formatSize(bytes: number | undefined): string | undefined {
	if (bytes === undefined || bytes <= 0) return undefined;
	return t().updatesMegabytes((bytes / (1024 * 1024)).toFixed(1));
}

function statusTitle(phase: UpdatePhase, availableRelease: AppRelease | undefined): string {
	if (phase.status === "ready") return t().updatesInstallReady(phase.release.version);
	if (availableRelease !== undefined) return t().updatesAvailableTitle(availableRelease.version);
	return t().updatesUpToDate();
}

function UpdateStatusIcon({ phase, available }: { phase: UpdatePhase; available: boolean }): ReactNode {
	const { colors } = useTheme();
	if (phase.status === "ready") return <PackageCheck size={iconSize.xl} color={colors.online} />;
	if (phase.status === "error") return <CircleAlert size={iconSize.xl} color={colors.danger} />;
	if (available) return <Download size={iconSize.xl} color={colors.accent} />;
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
	const availableRelease = release !== undefined && isUpdateAvailable(release, installedVersion) ? release : undefined;
	const percent = updateProgressPercent(phase);
	const totalBytes = updatePhaseSize(phase);

	return (
		<View style={[styles.card, { backgroundColor: colors.surface }]}>
			<Row gap="md" align="center">
				<UpdateStatusIcon phase={phase} available={availableRelease !== undefined} />
				<Stack gap="xs" style={styles.statusText}>
					<AppText variant="heading">{statusTitle(phase, availableRelease)}</AppText>
					<AppText variant="caption">{t().updatesInstalledVersion(installedVersion)}</AppText>
					{availableRelease?.publishedAt !== undefined ? (
						<AppText variant="caption">{formatDate(availableRelease.publishedAt)}</AppText>
					) : null}
					{formatSize(totalBytes) !== undefined ? <AppText variant="caption">{formatSize(totalBytes)}</AppText> : null}
				</Stack>
			</Row>
			{phase.status === "downloading" ? (
				<Stack gap="xs" style={styles.progress}>
					<ProgressBar percent={percent} height={layout.progressHeight} />
					<AppText variant="caption">{t().updatesDownloading(Math.round(percent))}</AppText>
				</Stack>
			) : null}
			{phase.status === "verifying" ? <AppText variant="caption">{t().updatesVerifying()}</AppText> : null}
			{phase.status === "installing" ? <AppText variant="caption">{t().updatesInstalling()}</AppText> : null}
			{phase.status === "error" ? <AppText variant="error">{updateFailureMessage(phase.failure)}</AppText> : null}
			{availableRelease !== undefined && availableRelease.apkUrl === undefined ? (
				<AppText variant="caption">{t().updatesNoApk()}</AppText>
			) : null}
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
	const { colors } = useTheme();
	const available = release !== undefined && isUpdateAvailable(release, installedVersion) && release.apkUrl !== undefined;
	const busy = phase.status === "downloading" || phase.status === "verifying" || phase.status === "installing";
	const ready = phase.status === "ready";
	const failedInstall = phase.status === "error" && (phase.failure === "install" || phase.failure === "unsupported");
	const manualApkUrl = phase.status === "error" ? release?.apkUrl : undefined;

	return (
		<View style={styles.actions}>
			{phase.status === "downloading" ? <AppButton label={t().updatesCancelDownload()} variant="tonal" onPress={onCancel} /> : null}
			{ready ? (
				<AppButton label={t().updateInstall()} icon={<PackageCheck size={iconSize.md} color={colors.onAccent} />} onPress={onInstall} />
			) : null}
			{!(busy || ready) && available ? (
				<AppButton
					label={phase.status === "error" ? t().updatesDownloadAgain() : t().updateDownload()}
					icon={<Download size={iconSize.md} color={colors.onAccent} />}
					onPress={onDownload}
				/>
			) : null}
			{failedInstall ? (
				<AppButton label={t().updatesInstallOpenSettings()} variant="tonal" onPress={() => detach(openInstallSettingsAsync())} />
			) : null}
			{manualApkUrl !== undefined ? (
				<AppButton
					label={t().updatesManualDownload()}
					variant="ghost"
					icon={<ExternalLink size={iconSize.md} color={colors.textPrimary} />}
					onPress={() => detach(openURL(manualApkUrl))}
				/>
			) : null}
			<AppButton
				label={t().updatesCheckAgain()}
				variant={ready || available ? "ghost" : "tonal"}
				icon={<RefreshCw size={iconSize.md} color={colors.textPrimary} />}
				onPress={onCheckAgain}
			/>
			{release !== undefined ? (
				<AppButton
					label={t().updatesOpenRelease()}
					variant="ghost"
					icon={<ExternalLink size={iconSize.md} color={colors.textPrimary} />}
					onPress={() => detach(openURL(release.releaseUrl))}
				/>
			) : null}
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
			failed={isError}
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
