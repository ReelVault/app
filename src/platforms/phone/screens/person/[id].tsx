import type { PersonByIdResponse } from "@reelvault/sdk/common";
import { useLocalSearchParams, useRouter } from "expo-router";
import CloudOff from "lucide-react-native/icons/cloud-off";
import Film from "lucide-react-native/icons/film";
import type { ReactElement, ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { usePerson, usePersonCredits } from "@/common/features/browse/person-hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { formatBirthday } from "@/common/lib/format";
import { resolveImageUrl, toCardItem } from "@/common/lib/media-images";
import { headerFailureVisible, staleErrorVisible } from "@/common/lib/stale-error";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { Avatar } from "@/platforms/phone/ui/avatar";
import { PosterGrid } from "@/platforms/phone/ui/poster-grid";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Row } from "@/platforms/phone/ui/row";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { Screen } from "@/platforms/phone/ui/screen";
import { SkeletonGrid } from "@/platforms/phone/ui/skeleton";
import { Stack } from "@/platforms/phone/ui/stack";
import { StateView } from "@/platforms/phone/ui/state-view";
import { iconSize, layout, spacing } from "@/platforms/phone/ui/tokens";

const AVATAR_SIZE = 88;
const GRID_GUTTER = 6;

const styles = StyleSheet.create({
	header: {
		gap: layout.sectionGap,
		paddingTop: spacing.lg,
	},
	identity: {
		...rowStyle({ gap: "md", align: "center" }),
	},
	identityText: {
		flex: 1,
	},
	metaRow: {
		...rowStyle({ gap: "md", align: "center", wrap: true }),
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
	footer: {
		paddingVertical: spacing.lg,
	},
});

interface PersonHeaderProps {
	person: PersonByIdResponse;
	serverUrl: string | undefined;
	staleFailed: boolean;
	onRetry: () => void;
}

function PersonHeader({ person, serverUrl, staleFailed, onRetry }: PersonHeaderProps): ReactNode {
	const { colors } = useTheme();
	const birthday = formatBirthday(person.birthday);
	const avatarUri = person.imageId !== null ? resolveImageUrl(serverUrl, person.imageId, { width: 300 }) : undefined;
	const birthdayLabel = birthday === undefined ? "" : `${t().personBirthday()}: ${birthday}`;
	return (
		<View style={styles.header}>
			<View style={styles.identity}>
				<Avatar uri={avatarUri} name={person.name} size={AVATAR_SIZE} />
				<Stack gap="sm" style={styles.identityText}>
					<AppText variant="title" color={colors.accent} numberOfLines={2}>
						{person.name}
					</AppText>
					<View style={styles.metaRow}>
						{birthday !== undefined ? <AppText variant="label">{birthdayLabel}</AppText> : null}
						{person.knownCredits !== null ? (
							<Row gap="xs" align="center">
								<Film size={iconSize.xs} color={colors.textMuted} />
								<AppText variant="label">{person.knownCredits}</AppText>
							</Row>
						) : null}
					</View>
				</Stack>
			</View>
			<Stack gap="sm">
				<AppText variant="heading" color={colors.accent}>
					{t().personBiography()}
				</AppText>
				<AppText variant="body" style={styles.biography}>
					{person.biography ?? t().emptyGeneric()}
				</AppText>
			</Stack>
			<AppText variant="heading" color={colors.accent}>
				{t().personFilmography()}
			</AppText>
			{staleFailed ? (
				<Stack gap="sm">
					<AppText variant="caption">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="ghost" onPress={onRetry} />
				</Stack>
			) : null}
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
	const { colors } = useTheme();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const personId = typeof id === "string" ? id : "";
	const paramName = typeof name === "string" ? name : "";
	const serverUrl = useServerUrl();
	const personQuery = usePerson(personId);
	const credits = usePersonCredits(personId);
	const person = personQuery.data;

	const items = flattenPages(credits.data?.pages).map((item) => toCardItem(serverUrl, item));
	const loadMore = (): void => {
		loadNextPage(credits);
	};

	let listFooter: ReactElement | null = null;
	if (credits.isFetchingNextPage) {
		listFooter = <ActivityIndicator color={colors.accent} style={styles.footer} />;
	} else if (credits.isError && items.length > 0) {
		listFooter = (
			<View style={styles.footer}>
				<AppButton label={t().retryButton()} variant="ghost" onPress={() => retryLoadedPages(credits)} />
			</View>
		);
	}

	let personHeader: ReactElement | null = null;
	if (person !== undefined) {
		personHeader = (
			<View style={styles.headerInset}>
				<PersonHeader
					person={person}
					serverUrl={serverUrl}
					staleFailed={staleErrorVisible({ queryFailed: personQuery.isError, hasData: true })}
					onRetry={() => detach(personQuery.refetch())}
				/>
			</View>
		);
	} else if (headerFailureVisible({ queryFailed: personQuery.isError, hasHeaderData: false, itemCount: items.length })) {
		personHeader = (
			<View style={styles.headerInset}>
				<Stack gap="sm">
					<AppText variant="caption">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(personQuery.refetch())} />
				</Stack>
			</View>
		);
	}

	return (
		<Screen>
			<AppBar title={person?.name ?? paramName} onBack={() => router.back()} />
			<QueryState
				loading={personQuery.isLoading}
				failed={personQuery.isError && person === undefined && items.length === 0}
				onRetry={() => detach(personQuery.refetch())}
				empty={false}
				icon={CloudOff}
				emptyTitle=""
			>
				<PosterGrid
					items={items}
					onPressItem={(metadataId) => router.push(`/details/${metadataId}`)}
					onEndReached={loadMore}
					ListHeaderComponent={personHeader}
					ListFooterComponent={listFooter}
					ListEmptyComponent={<CreditsEmptyState credits={credits} />}
				/>
			</QueryState>
		</Screen>
	);
}
