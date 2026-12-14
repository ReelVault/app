import type { ReactNode } from "react";
import { Modal, StyleSheet, View } from "react-native";
import { overlay } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { layout, radius, spacing } from "@/platforms/phone/ui/tokens";
import { AppPressable } from "./app-pressable";

const styles = StyleSheet.create({
	backdrop: {
		flex: 1,
		backgroundColor: overlay.medium,
		alignItems: "center",
		justifyContent: "center",
		padding: layout.screenX,
	},
	card: {
		width: "100%",
		maxWidth: 360,
		gap: spacing.lg,
		padding: layout.screenX,
		borderRadius: radius.lg,
	},
});

interface DialogProps {
	visible?: boolean;
	onClose: () => void;
	children: ReactNode;
}

export function Dialog({ visible = true, onClose, children }: DialogProps) {
	const { colors } = useTheme();
	return (
		<Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
			<AppPressable style={styles.backdrop} onPress={onClose} pressedOpacity={1} pressedScale={1}>
				<View style={[styles.card, { backgroundColor: colors.surfaceElevated }]} onStartShouldSetResponder={() => true}>
					{children}
				</View>
			</AppPressable>
		</Modal>
	);
}
