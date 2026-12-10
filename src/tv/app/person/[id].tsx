import type { PersonWithRelations } from "@reelvault/sdk/common";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useServerUrl } from "@/features/browse/hooks";
import { usePerson, usePersonCredits } from "@/features/browse/person-hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { resolveImageUrl } from "@/lib/media-images";
import { TvAvatar } from "@/tv/ui/tv-avatar";
import { metadataGridItem } from "@/tv/ui/tv-grid-item";
import { TvPosterGrid } from "@/tv/ui/tv-grid-screen";
import { TvPageShell } from "@/tv/ui/tv-page-shell";
import { TvQueryStatus } from "@/tv/ui/tv-query-status";
import { TvText } from "@/tv/ui/tv-text";

const PHOTO_SIZE = 180;
const SIDEBAR_WIDTH = 280;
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
});

function formatBirthday(birthday: string | null): string | undefined {
	if (birthday === null) return undefined;
	const date = new Date(birthday);
	if (Number.isNaN(date.getTime())) return undefined;
	return date.toLocaleDateString();
}

interface PersonProfileProps {
	person: PersonWithRelations;
	serverUrl: string | undefined;
}

function PersonProfile({ person, serverUrl }: PersonProfileProps) {
	const avatarUri = person.imageId !== null ? resolveImageUrl(serverUrl, person.imageId, { width: 360 }) : undefined;
	const birthday = formatBirthday(person.birthday);
	const birthdayLabel = birthday === undefined ? undefined : `${t().personBirthday()}: ${birthday}`;
	return (
		<View style={styles.sidebar}>
			<TvAvatar uri={avatarUri} name={person.name} size={PHOTO_SIZE} />
			<TvText variant="title" numberOfLines={2}>
				{person.name}
			</TvText>
			{birthdayLabel !== undefined ? <TvText variant="label">{birthdayLabel}</TvText> : null}
			<TvText variant="body" numberOfLines={BIO_LINES}>
				{person.biography ?? t().emptyGeneric()}
			</TvText>
		</View>
	);
}

interface PersonPlaceholderProps {
	name: string;
	loading: boolean;
	failed: boolean;
	onRetry: () => void;
}

function PersonPlaceholder({ name, loading, failed, onRetry }: PersonPlaceholderProps) {
	return (
		<View style={styles.sidebar}>
			<TvText variant="title" numberOfLines={2}>
				{name}
			</TvText>
			<TvQueryStatus loading={loading} failed={failed} emptyMessage={t().emptyGeneric()} onRetry={onRetry} />
		</View>
	);
}

export default function TvPersonScreen() {
	const router = useRouter();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const personId = typeof id === "string" ? id : "";
	const paramName = typeof name === "string" ? name : "";
	const serverUrl = useServerUrl();
	const personQuery = usePerson(personId);
	const credits = usePersonCredits(personId);
	const person = personQuery.data;
	const items = (credits.data?.pages ?? []).flatMap((page) => page.data.map((metadata) => metadataGridItem(serverUrl, metadata)));

	return (
		<TvPageShell onBack={() => router.back()}>
			<View style={styles.body}>
				{person !== undefined ? (
					<PersonProfile person={person} serverUrl={serverUrl} />
				) : (
					<PersonPlaceholder
						name={paramName}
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
							if (credits.hasNextPage && !credits.isFetchingNextPage) detach(credits.fetchNextPage());
						}}
						header={
							<TvText variant="heading" style={styles.heading}>
								{t().personFilmography()}
							</TvText>
						}
						footer={credits.isFetchingNextPage ? <TvText variant="caption">{t().loadingGeneric()}</TvText> : undefined}
						empty={
							<TvQueryStatus
								loading={credits.isLoading}
								failed={credits.isError}
								emptyMessage={t().emptyGeneric()}
								onRetry={() => detach(credits.refetch())}
							/>
						}
					/>
				</View>
			</View>
		</TvPageShell>
	);
}
