import type { MetadataListInclude } from "@reelvault/sdk/common";

import { metadataListIdFields } from "@/common/api/queries/fields";

export interface MetadataStatesQuery {
	metadataIds: string;
	fields: typeof metadataListIdFields;
	include: MetadataListInclude[];
}

/** One minimal state read for a set of titles; repeated ids are named once in a stable order. */
export function metadataStatesQuery(metadataIds: readonly string[]): MetadataStatesQuery {
	const uniqueIds = [...new Set(metadataIds)].toSorted();
	return {
		metadataIds: uniqueIds.join(","),
		fields: metadataListIdFields,
		include: ["state"],
	};
}
