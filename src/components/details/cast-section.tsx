import { FlashList } from "@shopify/flash-list";
import type { ReactNode } from "react";
import { View } from "react-native";
import { detailsStyles } from "@/components/details/details-styles";
import { AppPressable } from "@/components/ui/app-pressable";
import { AppText } from "@/components/ui/app-text";
import { Avatar } from "@/components/ui/avatar";
import type { castMembers } from "@/features/details/details-logic";
import { t } from "@/i18n/messages";
import { resolveImageUrl } from "@/lib/media-images";
import { useTheme } from "@/lib/theme-context";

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
