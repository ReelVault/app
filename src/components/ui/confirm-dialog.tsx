import { StyleSheet, View } from "react-native";
import { layout, spacing } from "@/lib/theme";
import { AppButton } from "./app-button";
import { AppText } from "./app-text";
import { Dialog } from "./dialog";

const styles = StyleSheet.create({
	buttons: {
		flexDirection: "row",
		gap: spacing.sm,
		justifyContent: "flex-end",
	},
	button: {
		flex: 1,
		minHeight: layout.touchTarget,
	},
});

interface ConfirmDialogProps {
	visible: boolean;
	title: string;
	message?: string;
	confirmLabel: string;
	cancelLabel: string;
	destructive?: boolean;
	loading?: boolean;
	onConfirm: () => void;
	onCancel: () => void;
}

export function ConfirmDialog({
	visible,
	title,
	message,
	confirmLabel,
	cancelLabel,
	destructive = false,
	loading = false,
	onConfirm,
	onCancel,
}: ConfirmDialogProps) {
	return (
		<Dialog visible={visible} onClose={onCancel}>
			<AppText variant="heading">{title}</AppText>
			{message ? <AppText>{message}</AppText> : null}
			<View style={styles.buttons}>
				<AppButton label={cancelLabel} variant="ghost" style={styles.button} onPress={onCancel} />
				<AppButton
					label={confirmLabel}
					variant={destructive ? "danger" : "primary"}
					loading={loading}
					style={styles.button}
					onPress={onConfirm}
				/>
			</View>
		</Dialog>
	);
}
