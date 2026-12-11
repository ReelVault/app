import type { MetadataDetailsViewResponse } from "@reelvault/sdk/common";
import type { ReactNode } from "react";
import { View } from "react-native";
import { t } from "@/common/i18n/messages";
import { useTheme } from "@/common/lib/theme-context";
import { AppText } from "@/common/ui/app-text";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { Chip } from "@/platforms/phone/ui/chip";
import { detailsStyles } from "@/platforms/phone/ui/details/details-styles";

const OVERVIEW_LINES = 4;

const OVERVIEW_COLLAPSE_LENGTH = 200;

export function DetailsOverview({
	metadata,
	expanded,
	onToggle,
	onOpenGenre,
}: {
	metadata: MetadataDetailsViewResponse["metadata"];
	expanded: boolean;
	onToggle: () => void;
	onOpenGenre: (id: string) => void;
}): ReactNode {
	const { colors } = useTheme();
	return (
		<>
			<AppText variant="heading">{t().descriptionSection()}</AppText>
			<AppText style={detailsStyles.overview} numberOfLines={expanded ? undefined : OVERVIEW_LINES}>
				{metadata.overview ?? t().detailsNoDescription()}
			</AppText>
			{metadata.genres.length > 0 && expanded ? (
				<View style={detailsStyles.section}>
					<AppText variant="heading">{t().filterGenre()}</AppText>
					<View style={detailsStyles.chipRow}>
						{metadata.genres.map((genre) => (
							<Chip key={genre.id} label={genre.name} onPress={() => onOpenGenre(genre.id)} />
						))}
					</View>
				</View>
			) : null}
			{(metadata.overview?.length ?? 0) > OVERVIEW_COLLAPSE_LENGTH || metadata.genres.length > 0 ? (
				<AppPressable style={detailsStyles.overviewToggle} onPress={onToggle} accessibilityRole="button" hitSlop={8}>
					<AppText variant="label" color={colors.accent}>
						{expanded ? t().detailsShowLess() : t().detailsShowMore()}
					</AppText>
				</AppPressable>
			) : null}
		</>
	);
}
