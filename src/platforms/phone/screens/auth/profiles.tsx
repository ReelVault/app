import type { Profile, ProfilePolicy } from "@reelvault/sdk/common";
import { useQueryClient } from "@tanstack/react-query";
import { type ImagePickerAsset, launchImageLibraryAsync } from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import LogOut from "lucide-react-native/icons/log-out";
import Pencil from "lucide-react-native/icons/pencil";
import Users from "lucide-react-native/icons/users";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { StyleSheet } from "react-native";

import { profileHasPinFields } from "@/common/api/queries/fields";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { isValidPin, PIN_MAX_LENGTH, sanitizePin, UNLOCK_PIN_MAX_LENGTH } from "@/common/features/session/pin-policy";
import { deleteProfileAndSyncSession } from "@/common/features/session/profile-deletion";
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
import { withCleanup } from "@/common/lib/async";
import { detach } from "@/common/lib/detach";
import { fetchBlob } from "@/common/lib/http";
import { hrefWithReturnTo, safeReturnTo } from "@/common/lib/route-manifest";
import { staleErrorVisible } from "@/common/lib/stale-error";
import type { ThemeColors } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { showToast } from "@/common/lib/toast-store";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { AppTextInput } from "@/platforms/phone/ui/app-text-input";
import { Avatar } from "@/platforms/phone/ui/avatar";
import { ChoiceRow } from "@/platforms/phone/ui/choice-row";
import { ConfirmDialog } from "@/platforms/phone/ui/confirm-dialog";
import { Dialog } from "@/platforms/phone/ui/dialog";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Row } from "@/platforms/phone/ui/row";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { Screen } from "@/platforms/phone/ui/screen";
import { Stack } from "@/platforms/phone/ui/stack";
import { iconSize, layout, radius, spacing } from "@/platforms/phone/ui/tokens";

function resolvePinUpdate(value: string, remove: boolean): string | null | undefined {
	if (remove) return null;
	return value.length > 0 ? value : undefined;
}

function toPolicyId(selected: string): string | null {
	return selected === NO_PROFILE_POLICY ? null : selected;
}

const createStyles = (colors: ThemeColors) =>
	StyleSheet.create({
		container: {
			flex: 1,
		},
		heading: {
			color: colors.accent,
			textAlign: "center",
		},
		card: {
			position: "relative",
			width: 128,
			alignItems: "center",
			gap: spacing.sm,
			padding: spacing.lg,
			borderRadius: radius.lg,
			backgroundColor: colors.surface,
		},
		cardPressed: {
			opacity: 0.8,
		},
		cardSelecting: {
			opacity: 0.5,
		},
		editButton: {
			position: "absolute",
			top: spacing.xs,
			right: spacing.xs,
			width: 28,
			height: 28,
			alignItems: "center",
			justifyContent: "center",
			borderRadius: radius.full,
			backgroundColor: colors.surfaceElevated,
		},
		cardName: {
			flexShrink: 1,
			textAlign: "center",
		},
		cardNameRow: {
			...rowStyle({ gap: "xs", align: "center", justify: "center" }),
		},
		policyBadge: {
			color: colors.accent,
		},
		avatarRow: {
			...rowStyle({ gap: "md", align: "center" }),
		},
		authButton: {
			width: "100%",
			maxWidth: layout.formWidth,
			alignSelf: "center",
		},
	});

function useProfilesStyles() {
	const { colors } = useTheme();
	return useMemo(() => createStyles(colors), [colors]);
}

function PolicyPicker({
	policies,
	value,
	onChange,
	policiesFailed,
	onRetryPolicies,
}: {
	policies: readonly ProfilePolicy[];
	value: string;
	onChange: (next: string) => void;
	policiesFailed: boolean;
	onRetryPolicies: () => void;
}): ReactNode {
	if (policiesFailed) {
		return (
			<Stack gap="sm">
				<AppText variant="caption">{t().errorGeneric()}</AppText>
				<AppButton label={t().retryButton()} variant="ghost" onPress={onRetryPolicies} />
			</Stack>
		);
	}
	if (policies.length === 0) return null;
	const options = [
		{ key: NO_PROFILE_POLICY, label: t().profilePolicyNone() },
		...policies.map((policy) => ({ key: policy.id, label: policy.name })),
	];
	return <ChoiceRow label={t().profilePolicyLabel()} options={options} selected={value} onSelect={onChange} />;
}

function PinDialog({ profile, onClose, onSelected }: { profile: Profile; onClose: () => void; onSelected: () => void }): ReactNode {
	const { pin, setPin, selecting, errorMessage, submit, canSubmit } = usePinUnlock(profile, onSelected);

	return (
		<Dialog onClose={onClose}>
			<AppText variant="subtitle">{t().pinForTitle(profile.name)}</AppText>
			<AppTextInput
				label={t().pinLabel()}
				value={pin}
				onChangeText={setPin}
				secureTextEntry
				autoCapitalize="none"
				autoCorrect={false}
				maxLength={UNLOCK_PIN_MAX_LENGTH}
				onSubmitEditing={submit}
			/>
			{errorMessage ? <AppText variant="error">{errorMessage}</AppText> : null}
			<AppButton label={t().unlockButton()} loading={selecting} disabled={!canSubmit} onPress={submit} />
		</Dialog>
	);
}

function ProfileCard({
	profile,
	serverUrl,
	policies,
	onEdit,
	onSelected,
}: {
	profile: Profile;
	serverUrl: string | undefined;
	policies: readonly ProfilePolicy[];
	onEdit: () => void;
	onSelected: () => void;
}): ReactNode {
	const { colors } = useTheme();
	const styles = useProfilesStyles();
	const [selecting, setSelecting] = useState(false);
	const [pinVisible, setPinVisible] = useState(false);
	const { choose } = useProfileSelection({
		onSelected,
		onPinRequired: () => setPinVisible(true),
		onError: (message) => showToast(message, "error"),
		setBusy: setSelecting,
	});
	const policyName = policies.find((policy) => policy.id === profile.policyId)?.name;

	const handlePress = (): void => detach(choose(profile));

	return (
		<>
			<AppPressable
				style={({ pressed }) => [styles.card, pressed && styles.cardPressed, selecting && styles.cardSelecting]}
				onPress={handlePress}
			>
				<AppPressable
					style={styles.editButton}
					accessibilityRole="button"
					accessibilityLabel={t().editProfile()}
					hitSlop={8}
					onPress={(event) => {
						event.stopPropagation();
						onEdit();
					}}
				>
					<Pencil size={iconSize.sm} color={colors.textMuted} />
				</AppPressable>
				<Avatar uri={resolveAssetUrl(serverUrl, profile.avatarUrl)} name={profile.name} size={80} />
				<Row gap="xs" align="center" justify="center">
					<AppText variant="subtitle" style={styles.cardName} numberOfLines={1}>
						{profile.name}
					</AppText>
					{policyName !== undefined ? (
						<AppText variant="caption" style={styles.policyBadge}>
							{policyName}
						</AppText>
					) : null}
				</Row>
			</AppPressable>
			{pinVisible ? (
				<PinDialog
					profile={profile}
					onClose={() => setPinVisible(false)}
					onSelected={() => {
						setPinVisible(false);
						onSelected();
					}}
				/>
			) : null}
		</>
	);
}

function CreateProfileDialog({
	policies,
	policiesFailed,
	onRetryPolicies,
	onClose,
}: {
	policies: readonly ProfilePolicy[];
	policiesFailed: boolean;
	onRetryPolicies: () => void;
	onClose: () => void;
}): ReactNode {
	const { name, setName, pin, setPin, policyId, setPolicyId, creating, displayedError, canSubmit, create } = useCreateProfile({
		onCreated: onClose,
		clearSessionError: true,
		fallbackToSessionError: true,
		policiesLoadFailed: policiesFailed,
	});

	return (
		<Dialog onClose={onClose}>
			<AppText variant="heading">{t().addProfile()}</AppText>
			<AppTextInput label={t().profileNameLabel()} value={name} onChangeText={setName} maxLength={PROFILE_NAME_MAX_LENGTH} />
			<AppTextInput
				label={t().pinOptional()}
				value={pin}
				onChangeText={setPin}
				secureTextEntry
				keyboardType="number-pad"
				maxLength={PIN_MAX_LENGTH}
			/>
			<AppText variant="caption">{t().pinHint()}</AppText>
			<PolicyPicker
				policies={policies}
				value={policyId}
				onChange={setPolicyId}
				policiesFailed={policiesFailed}
				onRetryPolicies={onRetryPolicies}
			/>
			{displayedError ? <AppText variant="error">{displayedError}</AppText> : null}
			<AppButton label={t().createProfileButton()} loading={creating} disabled={!canSubmit} onPress={create} />
		</Dialog>
	);
}

function EditProfileDialog({
	profile,
	policies,
	policiesFailed,
	onRetryPolicies,
	serverUrl,
	onClose,
}: {
	profile: Profile;
	policies: readonly ProfilePolicy[];
	policiesFailed: boolean;
	onRetryPolicies: () => void;
	serverUrl: string | undefined;
	onClose: () => void;
}): ReactNode {
	const queryClient = useQueryClient();
	const initialPolicyId = profile.policyId ?? NO_PROFILE_POLICY;
	const [name, setName] = useState(profile.name);
	const [pin, setPin] = useState("");
	const [policyId, setPolicyId] = useState(initialPolicyId);
	const [avatar, setAvatar] = useState<ImagePickerAsset | undefined>();
	const [error, setError] = useState<string | undefined>();
	const [hasPin, setHasPin] = useState(false);
	const [removePin, setRemovePin] = useState(false);
	const [saving, setSaving] = useState(false);
	const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [deleteError, setDeleteError] = useState<string | undefined>();

	useEffect(() => {
		let cancelled = false;
		const loadPinStatus = async (): Promise<void> => {
			try {
				const { hasPin: pinSet } = await reelvault.profiles.get(profile.id, { fields: profileHasPinFields });
				if (!cancelled) setHasPin(pinSet);
			} catch {
				if (!cancelled) showToast(t().errorGeneric(), "error");
			}
		};
		detach(loadPinStatus());
		return () => {
			cancelled = true;
		};
	}, [profile.id]);

	const pickAvatar = async (): Promise<void> => {
		try {
			const result = await launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsMultipleSelection: false });
			const asset = result.assets?.[0];
			if (result.canceled || !asset) return;
			setAvatar(asset);
			setError(undefined);
		} catch {
			showToast(t().errorGeneric(), "error");
		}
	};

	const saveProfile = (): void => {
		const trimmedName = name.trim();
		setError(undefined);
		if (trimmedName.length === 0) {
			setError(t().profileNameRequired());
			return;
		}
		if (!isValidPin(pin)) {
			setError(t().pinHint());
			return;
		}
		const pinUpdate = resolvePinUpdate(pin, removePin);
		setSaving(true);
		detach(
			withCleanup(
				async () => {
					try {
						await reelvault.profiles.update(profile.id, {
							name: trimmedName,
							...(policyId === initialPolicyId ? {} : { policyId: toPolicyId(policyId) }),
							...(pinUpdate === undefined ? {} : { pin: pinUpdate }),
						});
						if (avatar) {
							const blob = await fetchBlob(avatar.uri);
							await reelvault.profiles.uploadAvatar(profile.id, blob);
						}
						await queryClient.invalidateQueries({ queryKey: queryKeys.profiles });
						if (useSessionStore.getState().activeProfile?.id === profile.id) await useSessionStore.getState().refresh();
						showToast(t().profileUpdated(), "success");
						onClose();
					} catch {
						setError(t().profileSaveFailed());
					}
				},
				() => setSaving(false),
			),
		);
	};

	const deleteProfile = (): void => {
		setDeleting(true);
		setDeleteError(undefined);
		const activeProfileId = useSessionStore.getState().activeProfile?.id;
		detach(
			withCleanup(
				async () => {
					try {
						await deleteProfileAndSyncSession({
							deleteProfile: () => reelvault.profiles.delete(profile.id),
							profileId: profile.id,
							activeProfileId,
							invalidateProfiles: () => queryClient.invalidateQueries({ queryKey: queryKeys.profiles }),
							validateSession: () => useSessionStore.getState().validateActive(),
						});
						showToast(t().profileDeleted(), "success");
						onClose();
					} catch {
						setDeleteError(t().profileDeleteFailed());
					}
				},
				() => setDeleting(false),
			),
		);
	};

	return (
		<>
			<Dialog onClose={onClose}>
				<AppText variant="heading">{t().editProfile()}</AppText>
				<Row gap="md" align="center">
					<Avatar
						uri={avatar?.uri ?? resolveAssetUrl(serverUrl, profile.avatarUrl)}
						name={name.length > 0 ? name : profile.name}
						size={64}
					/>
					<AppButton label={t().changeAvatarButton()} variant="ghost" loading={saving} onPress={() => detach(pickAvatar())} />
				</Row>
				<AppTextInput label={t().profileNameLabel()} value={name} onChangeText={setName} maxLength={PROFILE_NAME_MAX_LENGTH} />
				<AppTextInput
					label={t().pinOptional()}
					value={pin}
					onChangeText={(value) => {
						setPin(sanitizePin(value));
						setRemovePin(false);
					}}
					secureTextEntry
					keyboardType="number-pad"
					maxLength={PIN_MAX_LENGTH}
				/>
				<AppText variant="caption">{t().pinHint()}</AppText>
				{hasPin && pin.length === 0 && !removePin ? <AppText variant="caption">{t().pinSet()}</AppText> : null}
				{removePin ? <AppText variant="error">{t().pinRemoveConfirm()}</AppText> : null}
				{hasPin ? (
					<AppButton
						label={removePin ? t().confirmCancel() : t().pinRemove()}
						variant={removePin ? "ghost" : "danger"}
						disabled={saving}
						onPress={() => {
							setRemovePin((current) => !current);
							setPin("");
							setError(undefined);
						}}
					/>
				) : null}
				<PolicyPicker
					policies={policies}
					value={policyId}
					onChange={setPolicyId}
					policiesFailed={policiesFailed}
					onRetryPolicies={onRetryPolicies}
				/>
				{error ? <AppText variant="error">{error}</AppText> : null}
				{deleteError ? <AppText variant="error">{deleteError}</AppText> : null}
				<AppButton label={t().saveButton()} loading={saving} disabled={saving} onPress={saveProfile} />
				<AppButton
					label={t().deleteProfile()}
					variant="danger"
					disabled={saving || deleting}
					onPress={() => {
						setDeleteError(undefined);
						setDeleteConfirmVisible(true);
					}}
				/>
			</Dialog>
			<ConfirmDialog
				visible={deleteConfirmVisible}
				title={t().deleteProfileTitle()}
				message={deleteError ?? t().deleteProfileMessage()}
				confirmLabel={t().deleteProfile()}
				cancelLabel={t().confirmCancel()}
				destructive
				loading={deleting}
				onConfirm={deleteProfile}
				onCancel={() => {
					setDeleteConfirmVisible(false);
					setDeleteError(undefined);
				}}
			/>
		</>
	);
}

export default function ProfilesScreen() {
	const styles = useProfilesStyles();
	const router = useRouter();
	const { colors } = useTheme();
	const status = useSessionStore((state) => state.status);
	const activeProfile = useSessionStore((state) => state.activeProfile);
	const { serverUrl } = useProfileIdentity();
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const clearError = useSessionStore((state) => state.clearError);
	const logoutConfirm = useLogoutConfirm();
	const [createVisible, setCreateVisible] = useState(false);
	const [editTarget, setEditTarget] = useState<Profile | undefined>();

	const { returnTo: returnToParam } = useLocalSearchParams<{ returnTo?: string }>();
	const returnTo = safeReturnTo(returnToParam, "phone");

	useEffect(() => {
		if (status === "anonymous") router.replace(hrefWithReturnTo("/auth/login", returnTo));
	}, [status, router, returnTo]);

	const sessionReady = status === "profileRequired" || status === "ready";
	const { profilesQuery, profiles, policiesQuery, policies } = useProfilesQueries(sessionReady);
	const retryPolicies = (): void => detach(policiesQuery.refetch());
	const selectAndOpenHome = (): void => {
		router.replace(returnTo ?? "/(main)/home");
	};

	return (
		<Screen scroll contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}>
			<Stack gap="lg" justify="center" style={styles.container}>
				<AppText variant="title" style={styles.heading}>
					{t().profilesTitle()}
				</AppText>
				{staleErrorVisible({ queryFailed: profilesQuery.isError, hasData: profiles.length > 0 }) ? (
					<Stack gap="sm">
						<AppText variant="caption">{t().errorGeneric()}</AppText>
						<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(profilesQuery.refetch())} />
					</Stack>
				) : null}
				<QueryState
					loading={profilesQuery.isLoading}
					failed={profilesQuery.isError && profiles.length === 0}
					onRetry={() => detach(profilesQuery.refetch())}
					empty={!(profilesQuery.isLoading || profilesQuery.isError) && profiles.length === 0}
					emptyTitle={t().profilesEmpty()}
					icon={Users}
					skeleton={<AppText variant="body">{t().loadingProfiles()}</AppText>}
				>
					<Row gap="lg" justify="center" wrap>
						{profiles.map((profile) => (
							<ProfileCard
								key={profile.id}
								profile={profile}
								serverUrl={serverUrl}
								policies={policies}
								onEdit={() => setEditTarget(profile)}
								onSelected={selectAndOpenHome}
							/>
						))}
					</Row>
				</QueryState>
				{errorMessage ? <AppText variant="error">{errorMessage}</AppText> : null}
				{profileCreationBlocked(activeProfile) ? null : (
					<AppButton
						label={t().addProfile()}
						variant="ghost"
						style={styles.authButton}
						onPress={() => {
							clearError();
							setCreateVisible(true);
						}}
					/>
				)}
				<AppButton
					label={t().logoutButton()}
					variant="ghost"
					style={styles.authButton}
					icon={<LogOut size={iconSize.md} color={colors.textPrimary} />}
					loading={logoutConfirm.loggingOut}
					onPress={logoutConfirm.request}
				/>
			</Stack>
			{createVisible ? (
				<CreateProfileDialog
					policies={policies}
					policiesFailed={policiesQuery.isError}
					onRetryPolicies={retryPolicies}
					onClose={() => setCreateVisible(false)}
				/>
			) : null}
			{editTarget !== undefined ? (
				<EditProfileDialog
					profile={editTarget}
					policies={policies}
					policiesFailed={policiesQuery.isError}
					onRetryPolicies={retryPolicies}
					serverUrl={serverUrl}
					onClose={() => setEditTarget(undefined)}
				/>
			) : null}
			<ConfirmDialog
				visible={logoutConfirm.visible}
				title={t().logoutConfirmTitle()}
				message={t().logoutConfirmMessage()}
				confirmLabel={t().logoutButton()}
				cancelLabel={t().confirmCancel()}
				destructive
				loading={logoutConfirm.loggingOut}
				onConfirm={logoutConfirm.confirm}
				onCancel={logoutConfirm.cancel}
			/>
		</Screen>
	);
}
