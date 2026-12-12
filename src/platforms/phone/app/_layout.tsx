import { View } from "react-native";
import { AppRoot, AppStack } from "@/common/ui/app-root";
import { OfflineBanner } from "@/common/ui/offline-banner";
import { registerPhoneDeviceNotifications } from "@/platforms/phone/features/notifications/device/bridge";
import { DeviceNotificationHost } from "@/platforms/phone/features/notifications/device/notification-host";
import { PhoneTabBar, TabBarVisibilityProvider, useTabBarShown } from "@/platforms/phone/ui/main-tab-bar";
import { ToastHost } from "@/platforms/phone/ui/toast";
import { UpdateBanner } from "@/platforms/phone/ui/update-banner";

registerPhoneDeviceNotifications();

function PhoneShell() {
	const tabBarShown = useTabBarShown();
	return (
		<TabBarVisibilityProvider visible={tabBarShown}>
			<View style={{ flex: 1 }}>
				<View style={{ flex: 1 }}>
					<AppStack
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
				{tabBarShown ? <PhoneTabBar /> : null}
			</View>
		</TabBarVisibilityProvider>
	);
}

export default function PhoneLayout() {
	return (
		<AppRoot>
			<PhoneShell />
		</AppRoot>
	);
}
