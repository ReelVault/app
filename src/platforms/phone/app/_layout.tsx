import { AppRoot, AppStack } from "@/common/ui/app-root";
import { OfflineBanner } from "@/common/ui/offline-banner";
import { registerPhoneDeviceNotifications } from "@/platforms/phone/features/notifications/device/bridge";
import { DeviceNotificationHost } from "@/platforms/phone/features/notifications/device/notification-host";
import { ToastHost } from "@/platforms/phone/ui/toast";
import { UpdateBanner } from "@/platforms/phone/ui/update-banner";

registerPhoneDeviceNotifications();

export default function PhoneLayout() {
	return (
		<AppRoot>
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
		</AppRoot>
	);
}
