import type { PersonWithRelations } from "@reelvault/sdk/common";
import { useLocalSearchParams, useRouter } from "expo-router";
import CloudOff from "lucide-react-native/icons/cloud-off";
import Film from "lucide-react-native/icons/film";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { AppBar } from "@/components/ui/app-bar";
import { AppText } from "@/components/ui/app-text";
import { Avatar } from "@/components/ui/avatar";
import { PosterGrid } from "@/components/ui/poster-grid";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { StateView } from "@/components/ui/state-view";
import { useServerUrl } from "@/features/browse/hooks";
import { usePerson, usePersonCredits } from "@/features/browse/person-hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { resolveImageUrl, toCardItem } from "@/lib/media-images";
import { iconSize, layout, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const AVATAR_SIZE = 88;
const GRID_GUTTER = 6;

const styles = StyleSheet.create({
	header: {
		gap: layout.sectionGap,
		paddingTop: spacing.lg,
	},
	identity: {
		flexDirection: "row",
		alignItems: "center",
		gap: spacing.md,
	},
	identityText: {
		flex: 1,
		gap: spacing.sm,
	},
	metaRow: {
		flexDirection: "row",
		flexWrap: "wrap",
		alignItems: "center",
		gap: spacing.md,
	},
	credit: {
		flexDirection: "row",
		alignItems: "center",
		gap: spacing.xs,
	},
	section: {
		gap: spacing.sm,
	},
	biography: {
		lineHeight: 20,
	},
	headerInset: {
		paddingHorizontal: GRID_GUTTER,
	},
	loadingBody: {
		gap: spacing.md,
		padding: spacing.xl,
	},
	empty: {
		textAlign: "center",
		padding: spacing.xl,
	},
	footerSentinel: {
		height: spacing.xl,
	},
});

function formatBirthday(birthday: string | null): string | undefined {
	if (birthday === null) return undefined;
	const date = new Date(birthday);
	if (Number.isNaN(date.getTime())) return undefined;
	return date.toLocaleDateString();
}

interface PersonHeaderProps {
	person: PersonWithRelations;
	serverUrl: string | undefined;
}

function PersonHeader({ person, serverUrl }: PersonHeaderProps): ReactNode {
	const { colors } = useTheme();
	const birthday = formatBirthday(person.birthday);
	const avatarUri = person.imageId !== null ? resolveImageUrl(serverUrl, person.imageId, { width: 300 }) : undefined;
	const birthdayLabel = birthday === undefined ? "" : `${t().personBirthday()}: ${birthday}`;
	return (
		<View style={styles.header}>
			<View style={styles.identity}>
				<Avatar uri={avatarUri} name={person.name} size={AVATAR_SIZE} />
				<View style={styles.identityText}>
					<AppText variant="title" color={colors.accent} numberOfLines={2}>
						{person.name}
					</AppText>
					<View style={styles.metaRow}>
						{birthday !== undefined ? <AppText variant="label">{birthdayLabel}</AppText> : null}
						{person.knownCredits !== null ? (
							<View style={styles.credit}>
								<Film size={iconSize.xs} color={colors.textMuted} />
								<AppText variant="label">{person.knownCredits}</AppText>
							</View>
						) : null}
					</View>
				</View>
			</View>
			<View style={styles.section}>
				<AppText variant="heading" color={colors.accent}>
					{t().personBiography()}
				</AppText>
				<AppText variant="body" style={styles.biography}>
					{person.biography ?? t().emptyGeneric()}
				</AppText>
			</View>
			<AppText variant="heading" color={colors.accent}>
				{t().personFilmography()}
			</AppText>
		</View>
	);
}

interface CreditsEmptyStateProps {
	credits: ReturnType<typeof usePersonCredits>;
}

function CreditsEmptyState({ credits }: CreditsEmptyStateProps): ReactNode {
	if (credits.isLoading) {
		return (
			<View style={styles.loadingBody}>
				<SkeletonGrid rows={2} />
				<AppText variant="caption">{t().loadingGeneric()}</AppText>
			</View>
		);
	}
	if (credits.isError) {
		return (
			<StateView
				icon={CloudOff}
				title={t().errorGeneric()}
				message={t().errorNetwork()}
				actionLabel={t().retryButton()}
				onAction={() => detach(credits.refetch())}
			/>
		);
	}
	return <AppText style={styles.empty}>{t().emptyGeneric()}</AppText>;
}

export default function PersonScreen(): ReactNode {
	const router = useRouter();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const personId = typeof id === "string" ? id : "";
	const paramName = typeof name === "string" ? name : "";
	const serverUrl = useServerUrl();
	const personQuery = usePerson(personId);
	const credits = usePersonCredits(personId);
	const person = personQuery.data;

	const items = (credits.data?.pages ?? []).flatMap((page) => page.data.map((item) => toCardItem(serverUrl, item)));
	const loadMore = (): void => {
		if (credits.hasNextPage && !credits.isFetchingNextPage) detach(credits.fetchNextPage());
	};

	return (
		<Screen>
			<AppBar title={person?.name ?? paramName} onBack={() => router.back()} />
			<QueryState
				loading={personQuery.isLoading}
				failed={personQuery.isError && person === undefined}
				onRetry={() => detach(personQuery.refetch())}
				empty={false}
				icon={CloudOff}
				emptyTitle=""
			>
				<PosterGrid
					items={items}
					onPressItem={(metadataId) => router.push(`/details/${metadataId}`)}
					onEndReached={loadMore}
					ListHeaderComponent={
						person === undefined ? null : (
							<View style={styles.headerInset}>
								<PersonHeader person={person} serverUrl={serverUrl} />
							</View>
						)
					}
					ListFooterComponent={credits.hasNextPage ? <View style={styles.footerSentinel} /> : null}
					ListEmptyComponent={<CreditsEmptyState credits={credits} />}
				/>
			</QueryState>
		</Screen>
	);
}
