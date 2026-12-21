import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { cardImagesInclude, metadataCardFields, personFields } from "@/common/api/queries/fields";
import { reelvault } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";

const PERSON_STALE_TIME = 600_000;
const CREDITS_PAGE_SIZE = 36;

export function usePerson(personId: string) {
	const ready = useSessionStore((state) => state.status === "ready");
	return useQuery({
		queryKey: ["people", personId],
		queryFn: () => reelvault.people.get(personId, { fields: personFields }),
		enabled: ready && personId.length > 0,
		staleTime: PERSON_STALE_TIME,
	});
}

function fetchCredits(personId: string, page: number) {
	return reelvault.metadata.list({
		personIds: personId,
		fields: metadataCardFields,
		include: cardImagesInclude,
		// These grids draw posters only; backdrops and logos stay on the server.
		imageTypes: "poster",
		sortBy: "popularity",
		sortOrder: "desc",
		limit: CREDITS_PAGE_SIZE,
		page,
	});
}

type CreditsPage = Awaited<ReturnType<typeof fetchCredits>>;

export function usePersonCredits(personId: string) {
	const ready = useSessionStore((state) => state.status === "ready");
	return useInfiniteQuery({
		queryKey: ["people", personId, "credits"],
		initialPageParam: 1,
		getNextPageParam: (last: CreditsPage, allPages: CreditsPage[]) => (last.page < last.totalPages ? allPages.length + 1 : undefined),
		queryFn: ({ pageParam }: { pageParam: number }) => fetchCredits(personId, pageParam),
		enabled: ready && personId.length > 0,
	});
}
