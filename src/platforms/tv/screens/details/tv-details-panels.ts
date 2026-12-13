export type TvDetailsPanel = "rating" | "playlist";

/** Opens the tapped panel, closes the other one, and closes the tapped one when it is already open. */
export function nextOpenPanel(current: TvDetailsPanel | null, tapped: TvDetailsPanel): TvDetailsPanel | null {
	return current === tapped ? null : tapped;
}
