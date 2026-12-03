import type { Profile } from "@reelvault/sdk/common";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ImagePickerAsset, launchImageLibraryAsync } from "expo-image-picker";
import { useRouter } from "expo-router";
import LogOut from "lucide-react-native/icons/log-out";
import Pencil from "lucide-react-native/icons/pencil";
import Users from "lucide-react-native/icons/users";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { StyleSheet, Switch, View } from "react-native";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { AppButton } from "@/components/ui/app-button";
import { AppPressable } from "@/components/ui/app-pressable";
import { AppText } from "@/components/ui/app-text";
import { AppTextInput } from "@/components/ui/app-text-input";
import { Avatar } from "@/components/ui/avatar";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { showToast } from "@/components/ui/toast-store";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { resolveAssetUrl } from "@/lib/asset-url";
import { withBusy, withCleanup } from "@/lib/async";
import { detach } from "@/lib/detach";
import { fetchBlob } from "@/lib/http";
import type { ThemeColors } from "@/lib/theme";
import { iconSize, layout, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const PIN_MAX_LENGTH = 8;
const PIN_MIN_LENGTH = 4;
const NON_DIGIT_REGEX = /\D/g;

function sanitizePin(value: string): string {
	return value.replace(NON_DIGIT_REGEX, "").slice(0, PIN_MAX_LENGTH);
}

function isValidPin(value: string): boolean {
	return value.length === 0 || (value.length >= PIN_MIN_LENGTH && value.length <= PIN_MAX_LENGTH);
}

function resolvePinUpdate(value: string, remove: boolean): string | null | undefined {
	if (remove) return null;
	return value.length > 0 ? value : undefined;
}

const createStyles = (colors: ThemeColors) =>
	StyleSheet.create({
		container: {
			flex: 1,
			justifyContent: "center",
			gap: spacing.lg,
			paddingHorizontal: layout.screenX,
		},
		heading: {
			color: colors.accent,
			textAlign: "center",
		},
		grid: {
			flexDirection: "row",
			flexWrap: "wrap",
			justifyContent: "center",
			gap: spacing.lg,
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
			flexDirection: "row",
			alignItems: "center",
			justifyContent: "center",
			gap: spacing.xs,
		},
		kidsBadge: {
			color: colors.accent,
		},
		kidsToggleRow: {
			flexDirection: "row",
			alignItems: "center",
			justifyContent: "space-between",
			gap: spacing.md,
		},
		avatarRow: {
			flexDirection: "row",
			alignItems: "center",
			gap: spacing.md,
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

interface KidsToggleProps {
	value: boolean;
	onChange: (next: boolean) => void;
}

function KidsToggle({ value, onChange }: KidsToggleProps) {
	const styles = useProfilesStyles();
	const { colors } = useTheme();
	const label = t().kidsProfile();
	return (
		<View style={styles.kidsToggleRow}>
			<AppText>{label}</AppText>
			<Switch
				value={value}
				onValueChange={onChange}
				trackColor={{ false: colors.border, true: colors.accent }}
				thumbColor={colors.onAccent}
				accessibilityLabel={label}
				accessibilityState={{ checked: value }}
			/>
		</View>
	);
}

function PinDialog({ profile, onClose, onSelected }: { profile: Profile; onClose: () => void; onSelected: () => void }): ReactNode {
	const selectProfile = useSessionStore((state) => state.selectProfile);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const [pin, setPin] = useState("");
	const [selecting, setSelecting] = useState(false);

	const submit = (): void => {
		setSelecting(true);
		detach(
			withCleanup(
				async () => {
					const switched = await selectProfile(profile.id, pin);
					if (switched) {
						onSelected();
					}
					setPin("");
				},
				() => setSelecting(false),
			),
		);
	};

	return (
		<Dialog onClose={onClose}>
			<AppText variant="subtitle">{t().pinForTitle(profile.name)}</AppText>
			<AppTextInput
				label={t().pinLabel()}
				value={pin}
				onChangeText={setPin}
				secureTextEntry
				keyboardType="number-pad"
				maxLength={PIN_MAX_LENGTH}
				onSubmitEditing={submit}
			/>
			{errorMessage ? <AppText variant="error">{errorMessage}</AppText> : null}
			<AppButton label={t().unlockButton()} loading={selecting} onPress={submit} />
		</Dialog>
	);
}

function ProfileCard({
	profile,
	serverUrl,
	onEdit,
	onSelected,
}: {
	profile: Profile;
	serverUrl: string | undefined;
	onEdit: () => void;
	onSelected: () => void;
}): ReactNode {
	const { colors } = useTheme();
	const styles = useProfilesStyles();
	const selectProfile = useSessionStore((state) => state.selectProfile);
	const [selecting, setSelecting] = useState(false);
	const [pinVisible, setPinVisible] = useState(false);

	const handlePress = (): void => {
		if (selecting) return;
		setSelecting(true);
		detach(
			withCleanup(
				async () => {
					try {
						const { hasPin } = await reelvault.profiles.getPinStatus(profile.id);
						if (hasPin) {
							setPinVisible(true);
							return;
						}
						const switched = await selectProfile(profile.id);
						if (switched) onSelected();
					} catch {
						showToast(t().errorGeneric(), "error");
					}
				},
				() => setSelecting(false),
			),
		);
	};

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
				<View style={styles.cardNameRow}>
					<AppText variant="subtitle" style={styles.cardName} numberOfLines={1}>
						{profile.name}
					</AppText>
					{profile.kids === true ? (
						<AppText variant="caption" style={styles.kidsBadge}>
							{t().kidsBadge()}
						</AppText>
					) : null}
				</View>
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

function CreateProfileDialog({ onClose }: { onClose: () => void }): ReactNode {
	const queryClient = useQueryClient();
	const clearError = useSessionStore((state) => state.clearError);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const [name, setName] = useState("");
	const [pin, setPin] = useState("");
	const [kids, setKids] = useState(false);
	const [creating, setCreating] = useState(false);
	const [error, setError] = useState<string | undefined>();
	const displayedError = error ?? errorMessage;

	const createProfile = (): void => {
		const trimmedName = name.trim();
		if (trimmedName.length === 0) return;
		if (!isValidPin(pin)) {
			setError(t().pinHint());
			return;
		}
		setError(undefined);
		clearError();
		detach(
			withBusy(setCreating, async () => {
				try {
					await reelvault.profiles.create({ name: trimmedName, kids, ...(pin.length > 0 ? { pin } : {}) });
					await queryClient.invalidateQueries({ queryKey: queryKeys.profiles });
					onClose();
				} catch (createError) {
					setError(createError instanceof Error ? createError.message : t().errorGeneric());
				}
			}),
		);
	};

	return (
		<Dialog onClose={onClose}>
			<AppText variant="heading">{t().addProfile()}</AppText>
			<AppTextInput label={t().profileNameLabel()} value={name} onChangeText={setName} />
			<AppTextInput
				label={t().pinOptional()}
				value={pin}
				onChangeText={(value) => setPin(sanitizePin(value))}
				secureTextEntry
				keyboardType="number-pad"
				maxLength={PIN_MAX_LENGTH}
			/>
			<AppText variant="caption">{t().pinHint()}</AppText>
			<KidsToggle value={kids} onChange={setKids} />
			{displayedError ? <AppText variant="error">{displayedError}</AppText> : null}
			<AppButton label={t().createProfileButton()} loading={creating} disabled={creating} onPress={createProfile} />
		</Dialog>
	);
}

function EditProfileDialog({ profile, onClose }: { profile: Profile; onClose: () => void }): ReactNode {
	const styles = useProfilesStyles();
	const queryClient = useQueryClient();
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const [name, setName] = useState(profile.name);
	const [pin, setPin] = useState("");
	const [kids, setKids] = useState(profile.kids === true);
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
				const { hasPin: pinSet } = await reelvault.profiles.getPinStatus(profile.id);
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
		const result = await launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsMultipleSelection: false });
		const asset = result.assets?.[0];
		if (result.canceled || !asset) return;
		setAvatar(asset);
		setError(undefined);
	};

	const saveProfile = (): void => {
		const trimmedName = name.trim();
		setError(undefined);
		if (trimmedName.length === 0) {
			setError(t().profileNameLabel());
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
							kids,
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
		detach(
			withCleanup(
				async () => {
					try {
						await reelvault.profiles.delete(profile.id);
						await queryClient.invalidateQueries({ queryKey: queryKeys.profiles });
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
				<View style={styles.avatarRow}>
					<Avatar
						uri={avatar?.uri ?? resolveAssetUrl(serverUrl, profile.avatarUrl)}
						name={name.length > 0 ? name : profile.name}
						size={64}
					/>
					<AppButton label={t().changeAvatarButton()} variant="ghost" loading={saving} onPress={pickAvatar} />
				</View>
				<AppTextInput label={t().profileNameLabel()} value={name} onChangeText={setName} />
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
				<KidsToggle value={kids} onChange={setKids} />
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
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const logout = useSessionStore((state) => state.logout);
	const clearError = useSessionStore((state) => state.clearError);
	const [loggingOut, setLoggingOut] = useState(false);
	const [logoutConfirmVisible, setLogoutConfirmVisible] = useState(false);
	const [createVisible, setCreateVisible] = useState(false);
	const [editTarget, setEditTarget] = useState<Profile | undefined>();

	useEffect(() => {
		if (status === "anonymous") router.replace("/auth/login");
	}, [status, router]);

	const { data, isLoading, isError, refetch } = useQuery({
		queryKey: queryKeys.profiles,
		queryFn: () => reelvault.profiles.getAll(),
		enabled: status === "profileRequired" || status === "ready",
	});
	const profiles = data?.data ?? [];
	const selectAndOpenHome = (): void => {
		router.replace("/(main)/home");
	};

	return (
		<Screen scroll contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}>
			<View style={styles.container}>
				<AppText variant="title" style={styles.heading}>
					{t().profilesTitle()}
				</AppText>
				<QueryState
					loading={isLoading}
					failed={isError}
					onRetry={() => detach(refetch())}
					icon={Users}
					skeleton={<AppText variant="body">{t().loadingProfiles()}</AppText>}
				>
					<View style={styles.grid}>
						{profiles.map((profile) => (
							<ProfileCard
								key={profile.id}
								profile={profile}
								serverUrl={serverUrl}
								onEdit={() => setEditTarget(profile)}
								onSelected={selectAndOpenHome}
							/>
						))}
					</View>
				</QueryState>
				{errorMessage ? <AppText variant="error">{errorMessage}</AppText> : null}
				<AppButton
					label={t().addProfile()}
					variant="ghost"
					style={styles.authButton}
					onPress={() => {
						clearError();
						setCreateVisible(true);
					}}
				/>
				<AppButton
					label={t().logoutButton()}
					variant="ghost"
					style={styles.authButton}
					icon={<LogOut size={iconSize.md} color={colors.textPrimary} />}
					loading={loggingOut}
					onPress={() => setLogoutConfirmVisible(true)}
				/>
			</View>
			{createVisible ? <CreateProfileDialog onClose={() => setCreateVisible(false)} /> : null}
			{editTarget !== undefined ? <EditProfileDialog profile={editTarget} onClose={() => setEditTarget(undefined)} /> : null}
			<ConfirmDialog
				visible={logoutConfirmVisible}
				title={t().logoutConfirmTitle()}
				message={t().logoutConfirmMessage()}
				confirmLabel={t().logoutButton()}
				cancelLabel={t().confirmCancel()}
				destructive
				loading={loggingOut}
				onConfirm={() => {
					setLoggingOut(true);
					detach(
						withCleanup(
							async () => {
								await logout();
								setLogoutConfirmVisible(false);
							},
							() => setLoggingOut(false),
						),
					);
				}}
				onCancel={() => setLogoutConfirmVisible(false)}
			/>
		</Screen>
	);
}
