import { StyleSheet } from "react-native";

import { overlay } from "@/common/lib/theme";
import { layout, radius, spacing, typography } from "@/platforms/phone/ui/tokens";

const OVERLAY_FILL = { position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0 };

export const playerStyles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: overlay.black,
	},
	tapLayer: {
		...OVERLAY_FILL,
	},
	controls: {
		...OVERLAY_FILL,
	},
	topControls: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		flexDirection: "row",
		alignItems: "center",
		gap: spacing.sm,
		paddingHorizontal: layout.screenX,
	},
	topSpacer: {
		flex: 1,
	},
	iconButton: {
		paddingHorizontal: spacing.md,
	},
	backButton: {
		width: layout.touchTarget,
		height: layout.touchTarget,
		borderRadius: radius.full,
		alignItems: "center",
		justifyContent: "center",
	},
	centerWrap: {
		...OVERLAY_FILL,
		alignItems: "center",
		justifyContent: "center",
	},
	centerButton: {
		width: 76,
		height: 76,
		borderRadius: radius.full,
		borderWidth: 2,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: overlay.soft,
	},
	centerGlyph: {
		color: overlay.white,
		fontSize: typography.title,
	},
	bottomControls: {
		position: "absolute",
		bottom: 0,
		left: 0,
		right: 0,
		gap: spacing.sm,
		paddingBottom: spacing.md,
	},
	seekRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: spacing.md,
	},
	timeLabel: {
		color: overlay.white,
		fontSize: typography.caption,
		minWidth: 44,
		textAlign: "center",
	},
	skipButton: {
		position: "absolute",
		right: layout.screenX,
		bottom: 96,
	},
	subtitleBar: {
		alignSelf: "center",
		marginBottom: 76,
		paddingHorizontal: layout.screenX,
		paddingVertical: spacing.sm,
		borderRadius: radius.sm,
		backgroundColor: overlay.medium,
		maxWidth: "90%",
	},
	subtitleText: {
		color: overlay.white,
		fontSize: typography.body,
		textAlign: "center",
	},
	subtitleAnchor: {
		...OVERLAY_FILL,
		alignItems: "center",
	},
	subtitleAnchorBottom: {
		justifyContent: "flex-end",
	},
	subtitleAnchorMiddle: {
		justifyContent: "center",
	},
	subtitleAnchorTop: {
		justifyContent: "flex-start",
		paddingTop: 88,
	},
	centerMessage: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		gap: spacing.md,
		padding: spacing.xl,
	},
	loadingOverlay: {
		...OVERLAY_FILL,
		alignItems: "center",
		justifyContent: "center",
		gap: spacing.md,
	},
	endOverlay: {
		...OVERLAY_FILL,
		backgroundColor: overlay.strong,
		alignItems: "center",
		justifyContent: "center",
		gap: spacing.lg,
	},
	endActions: {
		flexDirection: "row",
		gap: spacing.sm,
	},
});
