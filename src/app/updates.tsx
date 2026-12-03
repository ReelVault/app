import { useRouter } from "expo-router";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import CircleCheck from "lucide-react-native/icons/circle-check";
import Download from "lucide-react-native/icons/download";
import ExternalLink from "lucide-react-native/icons/external-link";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import Smartphone from "lucide-react-native/icons/smartphone";
import type { ReactNode } from "react";
import { ActivityIndicator, Linking, Platform, StyleSheet, View } from "react-native";
import { AppBar } from "@/components/ui/app-bar";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { StateView } from "@/components/ui/state-view";
import type { AppRelease } from "@/features/app-update/release";
import { isUpdateAvailable } from "@/features/app-update/release";
import { useAppUpdate } from "@/features/app-update/use-app-update";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { iconSize, layout, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const styles = StyleSheet.create({
	content: {
		gap: spacing.lg,
		paddingHorizontal: layout.screenX,
		paddingBottom: spacing.xxl,
	},
	card: {
		gap: spacing.md,
		padding: spacing.lg,
		borderRadius: radius.lg,
	},
	statusRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: spacing.md,
	},
	statusText: {
		flex: 1,
		gap: spacing.xs,
	},
	actions: {
		gap: spacing.sm,
	},
	changelog: {
		gap: spacing.sm,
	},
	loading: {
		paddingVertical: spacing.xxl,
	},
});

function openUrl(url: string): void {
	detach(Linking.openURL(url));
}

function UpdateStatusCard({
	available,
	availableRelease,
	installedVersion,
	publishedLabel,
	apkUrl,
}: {
	available: boolean;
	availableRelease: AppRelease | undefined;
	installedVersion: string;
	publishedLabel: string | undefined;
	apkUrl: string | undefined;
}): ReactNode {
	const { colors } = useTheme();
	return (
		<View style={[styles.card, { backgroundColor: colors.surface }]}>
			<View style={styles.statusRow}>
				{available ? <Download size={iconSize.xl} color={colors.accent} /> : <CircleCheck size={iconSize.xl} color={colors.online} />}
				<View style={styles.statusText}>
					<AppText variant="heading">
						{availableRelease !== undefined ? t().updatesAvailableTitle(availableRelease.version) : t().updatesUpToDate()}
					</AppText>
					<AppText variant="caption">{t().updatesInstalledVersion(installedVersion)}</AppText>
					{publishedLabel !== undefined ? <AppText variant="caption">{publishedLabel}</AppText> : null}
				</View>
			</View>
			{available && apkUrl === undefined ? <AppText variant="caption">{t().updatesNoApk()}</AppText> : null}
		</View>
	);
}

function UpdateChangelog({ release }: { release: AppRelease | undefined }): ReactNode {
	const { colors } = useTheme();
	if (release === undefined) return null;
	return (
		<View style={styles.changelog}>
			<AppText variant="label" color={colors.textMuted}>
				{t().updatesChangelog()}
			</AppText>
			<AppText variant="body">{release.notes.length > 0 ? release.notes : t().updatesNoChangelog()}</AppText>
		</View>
	);
}

function UpdateActions({
	available,
	apkUrl,
	release,
	onCheckAgain,
}: {
	available: boolean;
	apkUrl: string | undefined;
	release: AppRelease | undefined;
	onCheckAgain: () => void;
}): ReactNode {
	const { colors } = useTheme();
	return (
		<View style={styles.actions}>
			{available && apkUrl !== undefined ? (
				<AppButton
					label={t().updateDownload()}
					icon={<Download size={iconSize.md} color={colors.onAccent} />}
					onPress={() => openUrl(apkUrl)}
				/>
			) : null}
			{release !== undefined ? (
				<AppButton
					label={t().updatesOpenRelease()}
					variant="ghost"
					icon={<ExternalLink size={iconSize.md} color={colors.textPrimary} />}
					onPress={() => openUrl(release.releaseUrl)}
				/>
			) : null}
			<AppButton
				label={t().updatesCheckAgain()}
				variant="tonal"
				icon={<RefreshCw size={iconSize.md} color={colors.textPrimary} />}
				onPress={onCheckAgain}
			/>
		</View>
	);
}

function UpdateContent({
	installedVersion,
	release,
	isLoading,
	isError,
	refetch,
}: {
	installedVersion: string;
	release: AppRelease | undefined;
	isLoading: boolean;
	isError: boolean;
	refetch: () => void;
}): ReactNode {
	const { colors } = useTheme();
	const availableRelease = release !== undefined && isUpdateAvailable(release, installedVersion) ? release : undefined;
	const available = availableRelease !== undefined;
	const apkUrl = release?.apkUrl;
	const publishedLabel =
		release?.publishedAt === undefined
			? undefined
			: new Date(release.publishedAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });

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
			<View style={styles.content}>
				<UpdateStatusCard
					available={available}
					availableRelease={availableRelease}
					installedVersion={installedVersion}
					publishedLabel={publishedLabel}
					apkUrl={apkUrl}
				/>
				<UpdateChangelog release={release} />
				<UpdateActions available={available} apkUrl={apkUrl} release={release} onCheckAgain={refetch} />
			</View>
		</QueryState>
	);
}

export default function UpdatesScreen(): ReactNode {
	const router = useRouter();
	const { installedVersion, release, isLoading, isError, refetch } = useAppUpdate();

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
			<UpdateContent installedVersion={installedVersion} release={release} isLoading={isLoading} isError={isError} refetch={refetch} />
		</Screen>
	);
}
