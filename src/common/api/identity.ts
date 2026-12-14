export interface QueryIdentity {
	serverId: string;
	profileId: string;
}

export const ANONYMOUS_QUERY_IDENTITY: QueryIdentity = { serverId: "", profileId: "" };

export function normalizeIdentity(identity?: { serverId?: string | undefined; profileId?: string | undefined }): QueryIdentity {
	return { serverId: identity?.serverId ?? "", profileId: identity?.profileId ?? "" };
}

export function identityKey(identity: { serverId?: string | undefined; profileId?: string | undefined }): string {
	const normalized = normalizeIdentity(identity);
	return `${normalized.serverId}#${normalized.profileId}`;
}

/** Root segment of every identity-scoped query key: server first, then profile. */
export function identityRoot(identity: { serverId?: string | undefined; profileId?: string | undefined }): readonly string[] {
	const normalized = normalizeIdentity(identity);
	return ["identity", normalized.serverId, normalized.profileId];
}
