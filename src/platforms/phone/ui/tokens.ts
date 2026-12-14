export const phoneSpacing = { hairline: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const phoneTypography = { hero: 32, display: 28, title: 26, heading: 18, body: 16, label: 14, caption: 12 } as const;

export const phoneIconSize = { xs: 14, sm: 16, md: 20, lg: 24, xl: 28 } as const;

export const phoneLayout = {
	screenX: 20,
	formWidth: 440,
	sectionGap: 24,
	cardGap: 20,
	rowMinHeight: 48,
	touchTarget: 44,
	iconButton: 40,
	tabBarHeight: 56,
	railWidth: 0,
	headerTop: 8,
	headerBottom: 12,
	focusRing: 2,
	hairline: 1,
	progressHeight: 3,
	borderStrong: 1.5,
	listRowMinHeight: 56,
	inputHeight: 52,
} as const;

/** Names phone screens import. Values are the phone sets above, unchanged. */
export const spacing = phoneSpacing;
export const typography = phoneTypography;
export const iconSize = phoneIconSize;
export const layout = phoneLayout;

export const radius = { sm: 8, md: 12, lg: 16, full: 999 } as const;
