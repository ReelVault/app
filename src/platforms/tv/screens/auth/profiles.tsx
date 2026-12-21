import type { Profile, ProfilePolicy } from "@reelvault/sdk/common";
import { useLocalSearchParams, useRouter } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { FlatList, View } from "react-native";

import { PIN_MAX_LENGTH, UNLOCK_PIN_MAX_LENGTH } from "@/common/features/session/pin-policy";
import { useSessionStore } from "@/common/features/session/session-store";
import { useLogoutConfirm } from "@/common/features/session/use-logout-confirm";
import { useProfileIdentity } from "@/common/features/session/use-profile-identity";
import {
	NO_PROFILE_POLICY,
	PROFILE_NAME_MAX_LENGTH,
	useCreateProfile,
	usePinUnlock,
	useProfileSelection,
	useProfilesQueries,
} from "@/common/features/session/use-profiles";
import { profileCreationBlocked } from "@/common/features/viewer/viewer-logic";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";
import { detach } from "@/common/lib/detach";
import { hrefWithReturnTo, safeReturnTo } from "@/common/lib/route-manifest";
import { tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvAvatar } from "@/platforms/tv/ui/tv-avatar";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvAutoFocus } from "@/platforms/tv/ui/tv-focus-region";
import { TvFocusable } from "@/platforms/tv/ui/tv-focusable";
import { TvListRow } from "@/platforms/tv/ui/tv-list-row";
import { TvConfirmDialog } from "@/platforms/tv/ui/tv-panels";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { TvTextField } from "@/platforms/tv/ui/tv-text-field";

const AVATAR_SIZE = tvSize(144);
const CARD_WIDTH = tvSize(200);
const FORM_WIDTH = tvSize(420);

type ProfilesMode = "pick" | "pin" | "create";

function PinEntry({ profile, onCancel, onSelected }: { profile: Profile; onCancel: () => void; onSelected: () => void }): ReactNode {
	const { pin, setPin, selecting, errorMessage, submit, canSubmit } = usePinUnlock(profile, onSelected);
	return (
		<View style={{ width: FORM_WIDTH, gap: 16 }}>
			<TvText variant="heading" accessibilityRole="header">
				{t().pinForTitle(profile.name)}
			</TvText>
			<TvTextField
				label={t().pinLabel()}
				value={pin}
				onChangeText={setPin}
				secureTextEntry
				autoCapitalize="none"
				autoCorrect={false}
				maxLength={UNLOCK_PIN_MAX_LENGTH}
				returnKeyType="done"
				onSubmitEditing={submit}
			/>
			{errorMessage ? (
				<TvText variant="caption" color={tvColors.danger}>
					{errorMessage}
				</TvText>
			) : null}
			<TvButton primary label={t().unlockButton()} loading={selecting} disabled={!canSubmit} onPress={submit} />
			<TvButton label={t().confirmCancel()} onPress={onCancel} />
		</View>
	);
}

function CreateProfileForm({
	policies,
	policiesFailed,
	onRetryPolicies,
	onDone,
	onCancel,
}: {
	policies: readonly ProfilePolicy[];
	policiesFailed: boolean;
	onRetryPolicies: () => void;
	onDone: () => void;
	onCancel: () => void;
}): ReactNode {
	const { name, setName, pin, setPin, policyId, setPolicyId, creating, displayedError, canSubmit, create } = useCreateProfile({
		onCreated: onDone,
		policiesLoadFailed: policiesFailed,
	});
	const policyChoices = [NO_PROFILE_POLICY, ...policies.map((policy) => policy.id)];
	const policyLabel = policies.find((policy) => policy.id === policyId)?.name ?? t().profilePolicyNone();
	const cyclePolicy = (): void => {
		const index = policyChoices.indexOf(policyId);
		setPolicyId(policyChoices[(index + 1) % policyChoices.length] ?? NO_PROFILE_POLICY);
	};
	let policySection: ReactNode = null;
	if (policiesFailed) {
		policySection = (
			<View style={{ gap: 12, alignItems: "flex-start" }}>
				<TvText variant="caption" color={tvColors.danger}>
					{t().errorGeneric()}
				</TvText>
				<TvButton label={t().retryButton()} onPress={onRetryPolicies} />
			</View>
		);
	} else if (policies.length > 0) {
		policySection = <TvListRow label={t().profilePolicyLabel()} value={policyLabel} onPress={cyclePolicy} />;
	}
	return (
		<View style={{ width: FORM_WIDTH, gap: 16 }}>
			<TvText variant="heading" accessibilityRole="header">
				{t().addProfile()}
			</TvText>
			<TvTextField
				label={t().profileNameLabel()}
				value={name}
				onChangeText={setName}
				maxLength={PROFILE_NAME_MAX_LENGTH}
				returnKeyType="next"
			/>
			<TvTextField
				label={t().pinOptional()}
				value={pin}
				onChangeText={setPin}
				secureTextEntry
				keyboardType="number-pad"
				maxLength={PIN_MAX_LENGTH}
				returnKeyType="done"
				onSubmitEditing={create}
			/>
			<TvText variant="caption">{t().pinHint()}</TvText>
			{policySection}
			{displayedError ? (
				<TvText variant="caption" color={tvColors.danger}>
					{displayedError}
				</TvText>
			) : null}
			<TvButton primary label={t().createProfileButton()} loading={creating} disabled={!canSubmit} onPress={create} />
			<TvButton label={t().confirmCancel()} onPress={onCancel} />
		</View>
	);
}

function ProfileCard({
	profile,
	avatarUri,
	preferredFocus = false,
	onChoose,
}: {
	profile: Profile;
	avatarUri: string | undefined;
	preferredFocus?: boolean;
	onChoose: () => void;
}): ReactNode {
	return (
		<TvAutoFocus initial={preferredFocus}>
			<TvFocusable
				ring
				scale={1.08}
				borderRadius={tvMetrics.radiusLg}
				accessibilityLabel={profile.name}
				onPress={onChoose}
				style={{ width: CARD_WIDTH, alignItems: "center", gap: 14, paddingVertical: 16 }}
			>
				{({ focused }) => (
					<>
						<TvAvatar uri={avatarUri} name={profile.name} size={AVATAR_SIZE} recyclingKey={profile.id} />
						<TvText
							variant="label"
							numberOfLines={1}
							color={focused ? tvColors.textPrimary : tvColors.textSecondary}
							style={{ maxWidth: CARD_WIDTH - 24, textAlign: "center" }}
						>
							{profile.name}
						</TvText>
					</>
				)}
			</TvFocusable>
		</TvAutoFocus>
	);
}

export default function TvProfilesScreen() {
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const activeProfile = useSessionStore((state) => state.activeProfile);
	const { serverUrl } = useProfileIdentity();
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const logoutConfirm = useLogoutConfirm({ closeOnLogout: false });
	const [mode, setMode] = useState<ProfilesMode>("pick");
	const [pinTarget, setPinTarget] = useState<Profile | undefined>();
	const { returnTo: returnToParam } = useLocalSearchParams<{ returnTo?: string }>();
	const returnTo = safeReturnTo(returnToParam, "tv");
	const { choose, error: selectionError } = useProfileSelection({
		onSelected: () => router.replace(returnTo ?? "/(main)/home"),
		onPinRequired: (profile) => {
			setPinTarget(profile);
			setMode("pin");
		},
		clearSessionError: true,
	});

	useEffect(() => {
		if (status === "anonymous") router.replace(hrefWithReturnTo("/auth/login", returnTo));
	}, [status, router, returnTo]);

	const sessionReady = status === "profileRequired" || status === "ready";
	const { profilesQuery, profiles, policiesQuery, policies } = useProfilesQueries(sessionReady);

	let profilesContent: ReactNode = null;
	if (profiles.length > 0) {
		profilesContent = (
			<FlatList
				removeClippedSubviews={false}
				horizontal
				data={profiles}
				keyExtractor={(profile) => profile.id}
				initialNumToRender={8}
				maxToRenderPerBatch={4}
				windowSize={3}
				updateCellsBatchingPeriod={50}
				showsHorizontalScrollIndicator={false}
				contentContainerStyle={{ flexGrow: 1, justifyContent: "center", alignItems: "flex-start", gap: 24, paddingVertical: 24 }}
				renderItem={({ item, index }) => (
					<ProfileCard
						profile={item}
						avatarUri={resolveAssetUrl(serverUrl, item.avatarUrl)}
						preferredFocus={index === 0}
						onChoose={() => detach(choose(item))}
					/>
				)}
			/>
		);
	} else if (!(profilesQuery.isLoading || profilesQuery.isError)) {
		profilesContent = <TvText variant="body">{t().profilesEmpty()}</TvText>;
	}

	const pickView = (
		<View style={{ alignItems: "center", gap: 40, width: "100%" }}>
			{profilesQuery.isLoading ? <TvText variant="body">{t().loadingProfiles()}</TvText> : null}
			{profilesQuery.isError ? (
				<View style={{ alignItems: "center", gap: 16 }}>
					<TvText variant="body">{t().errorGeneric()}</TvText>
					<TvButton label={t().retryButton()} onPress={() => detach(profilesQuery.refetch())} />
				</View>
			) : null}
			{profilesContent}
			{selectionError || errorMessage ? (
				<TvText variant="caption" color={tvColors.danger}>
					{selectionError ?? errorMessage}
				</TvText>
			) : null}
			<View style={{ flexDirection: "row", gap: 16 }}>
				{profileCreationBlocked(activeProfile) ? null : <TvButton label={t().addProfile()} onPress={() => setMode("create")} />}
				<TvButton label={t().logoutButton()} onPress={logoutConfirm.request} />
			</View>
		</View>
	);

	const content = (() => {
		if (mode === "pin" && pinTarget !== undefined) {
			return (
				<PinEntry
					profile={pinTarget}
					onCancel={() => {
						setPinTarget(undefined);
						setMode("pick");
					}}
					onSelected={() => router.replace(returnTo ?? "/(main)/home")}
				/>
			);
		}
		if (mode === "create") {
			return (
				<CreateProfileForm
					policies={policies}
					policiesFailed={policiesQuery.isError}
					onRetryPolicies={() => detach(policiesQuery.refetch())}
					onDone={() => setMode("pick")}
					onCancel={() => setMode("pick")}
				/>
			);
		}
		return pickView;
	})();

	return (
		<View
			style={{
				flex: 1,
				alignItems: "center",
				justifyContent: "center",
				gap: 40,
				paddingHorizontal: tvMetrics.safeX,
				paddingVertical: tvMetrics.safeTop,
				backgroundColor: tvColors.background,
			}}
		>
			{mode === "pick" ? (
				<TvText variant="hero" accessibilityRole="header">
					{t().profilesTitle()}
				</TvText>
			) : null}
			{logoutConfirm.loggingOut ? <TvText variant="body">{t().loadingGeneric()}</TvText> : null}
			{content}
			{logoutConfirm.visible ? (
				<TvConfirmDialog
					title={t().logoutConfirmTitle()}
					message={t().logoutConfirmMessage()}
					confirmLabel={t().logoutButton()}
					cancelLabel={t().confirmCancel()}
					onConfirm={logoutConfirm.confirm}
					onCancel={logoutConfirm.cancel}
				/>
			) : null}
		</View>
	);
}
