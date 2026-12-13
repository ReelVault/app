import { requireNativeView } from "expo";
import type { ComponentType, Ref } from "react";
import type { ViewProps } from "react-native";

export interface TvFocusRegionHandle {
	releaseFocus: () => Promise<void>;
}

export interface TvFocusRegionProps extends ViewProps {
	/** The side rail: entered only by pressing left, never by up/down or focus fallback. */
	rail?: boolean;
	/** Set on the region inside a modal window. */
	dialog?: boolean;
	/** The current route, so focus is not carried over from one page to another by position. */
	page?: string;
	ref?: Ref<TvFocusRegionHandle>;
}

export const TvFocusRegion: ComponentType<TvFocusRegionProps> = requireNativeView("ReelvaultTvFocus");

export interface TvAutoFocusProps extends ViewProps {
	/** Focus moves to the content each time this turns true. */
	active?: boolean;
	/** Focus moves to the content if the person has not used the remote on this screen yet. */
	initial?: boolean;
}

export const TvAutoFocus: ComponentType<TvAutoFocusProps> = requireNativeView("ReelvaultTvFocus", "TvAutoFocusView");
