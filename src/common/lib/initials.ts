const WHITESPACE_SPLIT_REGEX = /\s+/;

export function initialsOf(name: string, maxParts = 2): string {
	return name
		.split(WHITESPACE_SPLIT_REGEX)
		.filter((part) => part.length > 0)
		.slice(0, maxParts)
		.map((part) => part.charAt(0).toUpperCase())
		.join("");
}
