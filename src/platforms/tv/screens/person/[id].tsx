import { useLocalSearchParams, useRouter } from "expo-router";
import type { ReactElement } from "react";
import { StyleSheet, View } from "react-native";

import type { PersonProfile as PersonProfileData } from "@/common/api/queries/fields";
import { useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { usePerson, usePersonCredits } from "@/common/features/browse/person-hooks";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { formatBirthday } from "@/common/lib/format";
import { resolveImageUrl } from "@/common/lib/media-images";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { retryResetKeyWithIdentity, useRetryAfterFailure } from "@/common/ui/query-retry";
import { tvColors, tvSize } from "@/platforms/tv/ui/tokens";
import { TvAvatar } from "@/platforms/tv/ui/tv-avatar";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { metadataGridItem } from "@/platforms/tv/ui/tv-grid-item";
import { TvPosterGrid } from "@/platforms/tv/ui/tv-grid-screen";
import { TvPageShell } from "@/platforms/tv/ui/tv-page-shell";
import { TvQueryStatus } from "@/platforms/tv/ui/tv-query-status";
import { TvText } from "@/platforms/tv/ui/tv-text";

const PHOTO_SIZE = tvSize(180);
const SIDEBAR_WIDTH = tvSize(280);
const BIO_LINES = 5;
const FILMOGRAPHY_COLUMNS = 4;

const styles = StyleSheet.create({
	body: {
		flex: 1,
		flexDirection: "row",
		gap: 32,
	},
	sidebar: {
		width: SIDEBAR_WIDTH,
		gap: 12,
	},
	filmography: {
		flex: 1,
	},
	heading: {
		paddingBottom: 12,
	},
	footer: {
		alignItems: "center",
		gap: 12,
		paddingVertical: 16,
	},
});

interface PersonProfileProps {
	person: PersonProfileData;
	serverUrl: string | undefined;
	staleFailed: boolean;
	onRetry: () => void;
}

function PersonProfile({ person, serverUrl, staleFailed, onRetry }: PersonProfileProps) {
	const avatarUri = person.imageId !== null ? resolveImageUrl(serverUrl, person.imageId, { width: 360 }) : undefined;
	const birthday = formatBirthday(person.birthday);
	const birthdayLabel = birthday === undefined ? undefined : `${t().personBirthday()}: ${birthday}`;
	return (
		<View style={styles.sidebar}>
			<TvAvatar uri={avatarUri} name={person.name} size={PHOTO_SIZE} />
			<TvText variant="title" accessibilityRole="header" numberOfLines={2}>
				{person.name}
			</TvText>
			{birthdayLabel !== undefined ? <TvText variant="label">{birthdayLabel}</TvText> : null}
			<TvText variant="body" numberOfLines={BIO_LINES}>
				{person.biography ?? t().emptyGeneric()}
			</TvText>
			{staleFailed ? (
				<View style={{ gap: 12, alignItems: "flex-start" }}>
					<TvText variant="caption" color={tvColors.danger}>
						{t().errorGeneric()}
					</TvText>
					<TvButton label={t().retryButton()} onPress={onRetry} />
				</View>
			) : null}
		</View>
	);
}

interface PersonPlaceholderProps {
	name: string;
	personId: string;
	loading: boolean;
	failed: boolean;
	onRetry: () => void;
}

function PersonPlaceholder({ name, personId, loading, failed, onRetry }: PersonPlaceholderProps) {
	return (
		<View style={styles.sidebar}>
			<TvText variant="title" accessibilityRole="header" numberOfLines={2}>
				{name}
			</TvText>
			<TvQueryStatus loading={loading} failed={failed} emptyMessage={t().emptyGeneric()} onRetry={onRetry} retryResetKey={personId} />
		</View>
	);
}

export default function TvPersonScreen() {
	const router = useRouter();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const personId = typeof id === "string" ? id : "";
	const paramName = typeof name === "string" ? name : "";
	const serverUrl = useServerUrl();
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const personQuery = usePerson(personId);
	const credits = usePersonCredits(personId);
	const person = personQuery.data;
	const items = flattenPages(credits.data?.pages).map((metadata) => metadataGridItem(serverUrl, metadata));

	const showRetryMore = useRetryAfterFailure(
		credits.isFetchingNextPage,
		credits.isError && items.length > 0,
		retryResetKeyWithIdentity(serverUrl, activeProfileId, personId),
	);
	let footer: ReactElement | undefined;
	if (showRetryMore) {
		footer = (
			<View style={styles.footer}>
				<TvText variant="caption">{t().errorGeneric()}</TvText>
				<TvButton label={t().retryButton()} primary onPress={() => retryLoadedPages(credits)} />
			</View>
		);
	} else if (credits.isFetchingNextPage) {
		footer = <TvText variant="caption">{t().loadingGeneric()}</TvText>;
	}

	return (
		<TvPageShell>
			<View style={styles.body}>
				{person !== undefined ? (
					<PersonProfile
						person={person}
						serverUrl={serverUrl}
						staleFailed={staleErrorVisible({ queryFailed: personQuery.isError, hasData: true })}
						onRetry={() => detach(personQuery.refetch())}
					/>
				) : (
					<PersonPlaceholder
						name={paramName}
						personId={personId}
						loading={personQuery.isLoading}
						failed={personQuery.isError}
						onRetry={() => detach(personQuery.refetch())}
					/>
				)}
				<View style={styles.filmography}>
					<TvPosterGrid
						items={items}
						columns={FILMOGRAPHY_COLUMNS}
						onSelect={(item) => router.push(`/details/${item.id}`)}
						onEndReached={() => {
							loadNextPage(credits);
						}}
						header={
							<TvText variant="heading" style={styles.heading}>
								{t().personFilmography()}
							</TvText>
						}
						footer={footer}
						empty={
							<TvQueryStatus
								loading={credits.isLoading}
								failed={credits.isError}
								emptyMessage={t().emptyGeneric()}
								onRetry={() => detach(credits.refetch())}
								retryResetKey={personId}
							/>
						}
					/>
				</View>
			</View>
		</TvPageShell>
	);
}
