import type { ReactNode } from "react";
import { View } from "react-native";

import type { DetailsMetadata } from "@/common/features/details/details-logic";
import { t } from "@/common/i18n/messages";
import { useTheme } from "@/common/lib/theme-context";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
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
	metadata: DetailsMetadata;
	expanded: boolean;
	onToggle: () => void;
	onOpenGenre: (genre: { id: string; name: string }) => void;
}): ReactNode {
	const { colors } = useTheme();
	const genres = metadata.genres ?? [];
	return (
		<>
			<AppText variant="heading">{t().descriptionSection()}</AppText>
			<AppText style={detailsStyles.overview} numberOfLines={expanded ? undefined : OVERVIEW_LINES}>
				{metadata.overview ?? t().detailsNoDescription()}
			</AppText>
			{genres.length > 0 && expanded ? (
				<View style={detailsStyles.section}>
					<AppText variant="heading">{t().filterGenre()}</AppText>
					<View style={detailsStyles.chipRow}>
						{genres.map((genre) => (
							<Chip key={genre.id} label={genre.name} onPress={() => onOpenGenre(genre)} />
						))}
					</View>
				</View>
			) : null}
			{(metadata.overview?.length ?? 0) > OVERVIEW_COLLAPSE_LENGTH || genres.length > 0 ? (
				<AppPressable style={detailsStyles.overviewToggle} onPress={onToggle} accessibilityRole="button" hitSlop={8}>
					<AppText variant="label" color={colors.accent}>
						{expanded ? t().detailsShowLess() : t().detailsShowMore()}
					</AppText>
				</AppPressable>
			) : null}
		</>
	);
}
