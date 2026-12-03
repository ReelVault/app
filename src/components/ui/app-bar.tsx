import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { ScreenHeader } from "./screen-header";

interface AppBarProps {
	title: string;
	onBack?: () => void;
	actions?: ReactNode;
	children?: ReactNode;
	style?: StyleProp<ViewStyle>;
}

export function AppBar({ title, onBack, actions, children, style }: AppBarProps) {
	return (
		<ScreenHeader title={title} onBack={onBack} actions={actions} style={style}>
			{children}
		</ScreenHeader>
	);
}
