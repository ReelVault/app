import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";
import { TvButton } from "./tv-button";
import { TvAutoFocus } from "./tv-focus-region";
import { TvText } from "./tv-text";
import { tvColors, tvMetrics } from "./tv-theme";

const PANEL_WIDTH = 460;
const STATE_ICON_CIRCLE = 112;
const STATE_ICON_SIZE = 52;

export interface TvConfirmPanelProps {
	title: string;
	message: string;
	confirmLabel: string;
	cancelLabel: string;
	onConfirm: () => void;
	onCancel: () => void;
}

export function TvConfirmPanel({ title, message, confirmLabel, cancelLabel, onConfirm, onCancel }: TvConfirmPanelProps) {
	return (
		<View
			style={{
				width: PANEL_WIDTH,
				alignSelf: "center",
				alignItems: "center",
				gap: 16,
				padding: 32,
				borderRadius: tvMetrics.radiusLg,
				backgroundColor: tvColors.surface,
			}}
		>
			<TvText variant="heading" style={{ textAlign: "center" }}>
				{title}
			</TvText>
			<TvText variant="body" style={{ textAlign: "center" }}>
				{message}
			</TvText>
			<View style={{ flexDirection: "row", gap: 12, marginTop: 8 }}>
				<TvAutoFocus active>
					<TvButton label={cancelLabel} onPress={onCancel} />
				</TvAutoFocus>
				<TvButton primary label={confirmLabel} onPress={onConfirm} />
			</View>
		</View>
	);
}

export interface TvStatePanelProps {
	icon: LucideIcon;
	title: string;
	message: string;
	children: ReactNode;
}

export function TvStatePanel({ icon: Icon, title, message, children }: TvStatePanelProps) {
	return (
		<View
			style={{
				flex: 1,
				alignItems: "center",
				justifyContent: "center",
				gap: 20,
				paddingHorizontal: tvMetrics.safeX,
				paddingVertical: tvMetrics.safeTop,
				backgroundColor: tvColors.background,
			}}
		>
			<View
				style={{
					width: STATE_ICON_CIRCLE,
					height: STATE_ICON_CIRCLE,
					borderRadius: STATE_ICON_CIRCLE / 2,
					alignItems: "center",
					justifyContent: "center",
					backgroundColor: tvColors.surfaceElevated,
				}}
			>
				<Icon size={STATE_ICON_SIZE} color={tvColors.textSecondary} />
			</View>
			<TvText variant="title" style={{ textAlign: "center" }}>
				{title}
			</TvText>
			<TvText variant="body" style={{ textAlign: "center", maxWidth: 560 }}>
				{message}
			</TvText>
			<View style={{ flexDirection: "row", gap: 16, marginTop: 12 }}>{children}</View>
		</View>
	);
}
