import { FlashList } from "@shopify/flash-list";
import type { ReactNode } from "react";
import { View } from "react-native";

import type { castMembers } from "@/common/features/details/details-logic";
import { t } from "@/common/i18n/messages";
import { resolveImageUrl } from "@/common/lib/media-images";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { useTheme } from "@/common/lib/theme-context";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { Avatar } from "@/platforms/phone/ui/avatar";
import { detailsStyles } from "@/platforms/phone/ui/details/details-styles";
import { Stack } from "@/platforms/phone/ui/stack";

export function CastSection({
	cast,
	serverUrl,
	loadFailed,
	onRetry,
	onOpenPerson,
}: {
	cast: ReturnType<typeof castMembers>;
	serverUrl: string | undefined;
	loadFailed: boolean;
	onRetry: () => void;
	onOpenPerson: (id: string) => void;
}): ReactNode {
	const { colors } = useTheme();
	if (cast.length === 0) {
		if (!loadFailed) return null;
		return (
			<View style={detailsStyles.section}>
				<AppText variant="heading">{t().castTitle()}</AppText>
				<AppText variant="body" color={colors.textMuted}>
					{t().errorGeneric()}
				</AppText>
				<AppButton label={t().retryButton()} variant="tonal" onPress={onRetry} />
			</View>
		);
	}
	return (
		<View style={detailsStyles.section}>
			<AppText variant="heading">{t().castTitle()}</AppText>
			{staleErrorVisible({ queryFailed: loadFailed, hasData: cast.length > 0 }) ? (
				<Stack gap="sm">
					<AppText variant="caption">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="ghost" onPress={onRetry} />
				</Stack>
			) : null}
			<FlashList
				horizontal
				showsHorizontalScrollIndicator={false}
				contentContainerStyle={detailsStyles.castRow}
				data={cast}
				keyExtractor={(entry) => entry.person.id}
				renderItem={({ item: { person, character } }) => (
					<AppPressable style={detailsStyles.castItem} onPress={() => onOpenPerson(person.id)}>
						<Avatar
							name={person.name}
							size={64}
							recyclingKey={person.id}
							uri={person.imageId !== null ? resolveImageUrl(serverUrl, person.imageId, { width: 200 }) : undefined}
						/>
						<AppText variant="caption" numberOfLines={2} style={detailsStyles.castText}>
							{person.name}
						</AppText>
						{character !== null ? (
							<AppText variant="caption" numberOfLines={2} color={colors.textMuted} style={detailsStyles.castText}>
								{character}
							</AppText>
						) : null}
					</AppPressable>
				)}
			/>
		</View>
	);
}
