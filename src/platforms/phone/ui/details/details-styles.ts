import { StyleSheet } from "react-native";
import { fontFamily } from "@/common/lib/fonts";
import { layout, overlay, radius, spacing, typography } from "@/common/lib/theme";

const EPISODE_THUMB_WIDTH = 120;

export const detailsStyles = StyleSheet.create({
	railStack: {
		gap: spacing.xl,
	},
	backdrop: {
		width: "100%",
	},
	backdropGradient: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		bottom: 0,
	},
	backdropContent: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		gap: spacing.sm,
		paddingHorizontal: layout.screenX,
		paddingBottom: spacing.lg,
	},
	title: {
		fontSize: typography.hero,
		fontFamily: fontFamily.display,
		lineHeight: typography.hero + 4,
	},
	metaRow: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: spacing.lg,
		alignItems: "center",
	},
	meta: {
		fontSize: typography.label,
	},
	ratingMeta: {
		flexDirection: "row",
		alignItems: "center",
		gap: spacing.xs,
	},
	buttons: {
		gap: spacing.md,
		paddingHorizontal: layout.screenX,
		paddingTop: spacing.lg,
		paddingBottom: spacing.sm,
	},
	primaryButtons: {
		flexDirection: "row",
		gap: spacing.md,
	},
	primaryAction: {
		flex: 1,
		minHeight: layout.touchTarget,
	},
	actionRow: {
		flexDirection: "row",
		flexWrap: "wrap",
		justifyContent: "space-around",
		paddingTop: spacing.sm,
	},
	actionItem: {
		minWidth: 84,
		minHeight: layout.touchTarget,
		alignItems: "center",
		justifyContent: "center",
		gap: spacing.xs,
	},
	actionLabel: {
		textAlign: "center",
	},
	disabledAction: {
		opacity: 0.4,
	},
	ratingRow: {
		flexDirection: "row",
		justifyContent: "space-around",
	},
	ratingItem: {
		alignItems: "center",
		gap: spacing.xs,
		minWidth: 72,
	},
	body: {
		gap: layout.cardGap,
		paddingHorizontal: layout.screenX,
		paddingBottom: spacing.xl,
	},
	overview: {
		fontSize: typography.body,
		lineHeight: 20,
	},
	overviewToggle: {
		minHeight: layout.touchTarget,
		justifyContent: "center",
	},
	section: {
		gap: spacing.lg,
	},
	chipRow: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: spacing.sm,
	},
	castRow: {
		paddingRight: spacing.md,
	},
	castItem: {
		width: 104,
		gap: spacing.xs,
		marginRight: spacing.md,
		alignItems: "flex-start",
	},
	castText: {
		textAlign: "left",
	},
	seasonChips: {
		flexGrow: 0,
	},
	progressTrack: {
		height: 6,
		borderRadius: radius.full,
		overflow: "hidden",
	},
	progressFill: {
		height: "100%",
		borderRadius: radius.full,
	},
	seasonChip: {
		minHeight: layout.touchTarget,
		justifyContent: "center",
		paddingHorizontal: spacing.lg,
		borderRadius: radius.full,
		borderWidth: 1,
		marginRight: spacing.sm,
	},
	seasonChipText: {
		fontSize: typography.label,
	},
	season: {
		gap: spacing.sm,
	},
	episode: {
		flexDirection: "row",
		gap: spacing.md,
		alignItems: "center",
		minHeight: 76,
		paddingVertical: spacing.sm,
	},
	episodeThumb: {
		width: EPISODE_THUMB_WIDTH,
		height: 68,
		borderRadius: radius.sm,
		overflow: "hidden",
		justifyContent: "center",
		alignItems: "center",
	},
	episodeBody: {
		flex: 1,
		gap: spacing.xs,
	},
	episodeProgress: {
		marginTop: spacing.xs,
		height: 3,
		borderRadius: radius.full,
		overflow: "hidden",
	},
	playBadge: {
		width: 34,
		height: 34,
		borderRadius: radius.full,
		backgroundColor: overlay.soft,
		alignItems: "center",
		justifyContent: "center",
	},
	backAppBar: {
		position: "absolute",
		top: layout.headerTop,
		left: 0,
		right: 0,
		zIndex: 10,
	},
});
