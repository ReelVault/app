import { StyleSheet } from "react-native";

import { AppText } from "@/platforms/phone/ui/app-text";
import { Row } from "@/platforms/phone/ui/row";
import { layout } from "@/platforms/phone/ui/tokens";

import { AppButton } from "./app-button";
import { Dialog } from "./dialog";

const styles = StyleSheet.create({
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
			<Row gap="sm" justify="flex-end">
				<AppButton label={cancelLabel} variant="ghost" style={styles.button} onPress={onCancel} />
				<AppButton
					label={confirmLabel}
					variant={destructive ? "danger" : "primary"}
					loading={loading}
					style={styles.button}
					onPress={onConfirm}
				/>
			</Row>
		</Dialog>
	);
}
