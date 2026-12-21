import type { ReactNode } from "react";
import { Modal, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tvColors, tvMetrics, tvSize } from "./tokens";
import { TvFocusRegion } from "./tv-focus-region";
import { TvText } from "./tv-text";

const DIALOG_WIDTH = tvSize(520);

export interface TvDialogProps {
	title: string;
	/** Run by the remote's back key. */
	onClose: () => void;
	width?: number;
	children: ReactNode;
}

/** A centered panel over the screen. Android keeps focus inside it and returns it to the opener on close. */
export function TvDialog({ title, onClose, width = DIALOG_WIDTH, children }: TvDialogProps): ReactNode {
	const insets = useSafeAreaInsets();
	return (
		<Modal transparent visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
			<TvFocusRegion
				dialog
				style={{
					flex: 1,
					alignItems: "center",
					justifyContent: "center",
					paddingTop: Math.max(tvMetrics.safeTop, insets.top),
					paddingBottom: Math.max(tvMetrics.safeBottom, insets.bottom),
					paddingLeft: Math.max(tvMetrics.safeX, insets.left),
					paddingRight: Math.max(tvMetrics.safeX, insets.right),
					backgroundColor: "rgba(0,0,0,0.78)",
				}}
			>
				<View
					style={{
						width,
						maxHeight: "86%",
						gap: 16,
						padding: tvSize(32),
						borderRadius: tvMetrics.radiusLg,
						backgroundColor: tvColors.surface,
					}}
				>
					<TvText variant="heading" accessibilityRole="header" style={{ textAlign: "center" }}>
						{title}
					</TvText>
					{children}
				</View>
			</TvFocusRegion>
		</Modal>
	);
}
