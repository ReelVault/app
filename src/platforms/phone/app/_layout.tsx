import type { ErrorBoundaryProps } from "expo-router";
import { memo } from "react";
import { View } from "react-native";

import { AppRoot, AppStack } from "@/common/ui/app-root";
import { AppRouteErrorBoundary } from "@/common/ui/app-route-error-boundary";
import { registerPhoneDeviceNotifications } from "@/platforms/phone/features/notifications/device/bridge";
import { DeviceNotificationHost } from "@/platforms/phone/features/notifications/device/notification-host";
import { useDeviceOrientationPolicy } from "@/platforms/phone/features/tablet-orientation";
import { PhoneTabBar, TabBarVisibilityProvider, useTabBarShown } from "@/platforms/phone/ui/main-tab-bar";
import { OfflineBanner } from "@/platforms/phone/ui/offline-banner";
import { ToastHost } from "@/platforms/phone/ui/toast";
import { UpdateBanner } from "@/platforms/phone/ui/update-banner";

registerPhoneDeviceNotifications();

/**
 * The navigator and its overlays depend on nothing the shell reads, so they are memoized: a
 * navigation re-renders the pathname subscribers (shell, tab bar) but not this subtree.
 */
const PhoneStack = memo(function PhoneStack() {
	return (
		<View style={{ flex: 1 }}>
			<AppStack
				surface="phone"
				extras={
					<>
						<OfflineBanner />
						<UpdateBanner />
						<DeviceNotificationHost />
						<ToastHost />
					</>
				}
			/>
		</View>
	);
});

function PhoneShell() {
	useDeviceOrientationPolicy();
	const tabBarShown = useTabBarShown();
	return (
		<TabBarVisibilityProvider visible={tabBarShown}>
			<View style={{ flex: 1 }}>
				<PhoneStack />
				{tabBarShown ? <PhoneTabBar /> : null}
			</View>
		</TabBarVisibilityProvider>
	);
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
	return <AppRouteErrorBoundary error={error} retry={retry} />;
}

export default function PhoneLayout() {
	return (
		<AppRoot>
			<PhoneShell />
		</AppRoot>
	);
}
