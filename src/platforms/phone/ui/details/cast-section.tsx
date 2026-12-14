import { FlashList } from "@shopify/flash-list";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { castMembers } from "@/common/features/details/details-logic";
import { t } from "@/common/i18n/messages";
import { resolveImageUrl } from "@/common/lib/media-images";
import { useTheme } from "@/common/lib/theme-context";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { Avatar } from "@/platforms/phone/ui/avatar";
import { detailsStyles } from "@/platforms/phone/ui/details/details-styles";

export function CastSection({
	cast,
	serverUrl,
	onOpenPerson,
}: {
	cast: ReturnType<typeof castMembers>;
	serverUrl: string | undefined;
	onOpenPerson: (id: string) => void;
}): ReactNode {
	const { colors } = useTheme();
	if (cast.length === 0) return null;
	return (
		<View style={detailsStyles.section}>
			<AppText variant="heading">{t().castTitle()}</AppText>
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
