import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

function occurrences(source: string, needle: string): number {
	return source.split(needle).length - 1;
}

const SDK_EMAIL_IMPORT = /import\{[^}]*isValidEmail[^}]*\}from"@reelvault\/sdk\/common";/;

describe("profile forms", () => {
	test("empty create and unlock actions are disabled and the create hook exposes its guard", () => {
		const hook = compactSource("src/common/features/session/use-profiles.ts");
		expect(hook).toContain("constcanSubmit=name.trim().length>0&&isValidPin(pin)&&!creating&&!policiesLoadFailed;");
		expect(hook).toContain("return{name,setName,pin,setPin,policyId,setPolicyId,creating,error,displayedError,canSubmit,create};");
		expect(hook).toContain("setError(t().profileNameRequired());");

		const phone = compactSource("src/platforms/phone/screens/auth/profiles.tsx");
		expect(occurrences(phone, "disabled={!canSubmit}")).toBeGreaterThanOrEqual(2);
		expect(phone).toContain("setError(t().profileNameRequired())");

		const tv = compactSource("src/platforms/tv/screens/auth/profiles.tsx");
		expect(occurrences(tv, "disabled={!canSubmit}")).toBeGreaterThanOrEqual(2);
	});
	test("profile name fields cap input at the server's 100-character limit", () => {
		const hook = compactSource("src/common/features/session/use-profiles.ts");
		expect(hook).toContain("exportconstPROFILE_NAME_MAX_LENGTH=100;");

		const phone = compactSource("src/platforms/phone/screens/auth/profiles.tsx");
		expect(occurrences(phone, "maxLength={PROFILE_NAME_MAX_LENGTH}")).toBe(2);
		expect(phone).toContain("profileNameLabel()}value={name}onChangeText={setName}maxLength={PROFILE_NAME_MAX_LENGTH}");

		const tv = compactSource("src/platforms/tv/screens/auth/profiles.tsx");
		expect(occurrences(tv, "maxLength={PROFILE_NAME_MAX_LENGTH}")).toBe(1);
	});
});

describe("security forms", () => {
	test("password and two-factor actions validate before calling the server", () => {
		const hook = compactSource("src/common/features/settings/use-security-screen.ts");
		expect(hook).toContain("passwordChangeProblem({currentPassword,newPassword,confirmPassword})");
		expect(hook).toContain("t().securityCurrentPasswordRequired()");
		expect(hook).toContain("isTotpCodeReady(totpCode)");
		expect(hook).toContain("t().totpCodeLength(TOTP_CODE_LENGTH)");
		expect(hook).toContain("confirmTwoFactor({code:totpCode.trim()})");
		expect(occurrences(hook, "t().securityPasswordRequired()")).toBe(3);
	});

	test("the TOTP field caps at the contract length and password fields carry autofill hints", () => {
		const phone = compactSource("src/platforms/phone/screens/security.tsx");
		expect(phone).toContain("maxLength={TOTP_CODE_LENGTH}");
		expect(phone).not.toContain("maxLength={8}");
		expect(occurrences(phone, 'textContentType="newPassword"')).toBe(2);
		expect(occurrences(phone, 'textContentType="password"')).toBe(3);

		const tv = compactSource("src/platforms/tv/screens/security.tsx");
		expect(occurrences(tv, 'textContentType="newPassword"')).toBe(2);
		expect(occurrences(tv, 'textContentType="password"')).toBe(2);
	});
});

describe("auth and connect forms", () => {
	test("login and register use the shared field validators and trim identity fields", () => {
		const login = compactSource("src/common/features/session/use-login-screen.ts");
		expect(login).toContain("canSubmitLogin({totpRequired,totp,email,password})");
		expect(login).toContain("login(email.trim(),password)");

		const register = compactSource("src/common/features/session/use-register-screen.ts");
		expect(register).toContain("canSubmitRegister({username,email,password})");
		expect(register).toContain("register(username.trim(),email.trim(),password)");
	});

	test("auth validation uses the SDK email validator and trims only at the form boundary", () => {
		const auth = compactSource("src/common/features/session/auth-validation.ts");
		expect(auth).toMatch(SDK_EMAIL_IMPORT);
		expect(auth).not.toContain("EMAIL_PATTERN");
		expect(auth).toContain("isValidEmail(email.trim())");
	});

	test("register shows the password rule and marks the field as a new password on both surfaces", () => {
		const phone = compactSource("src/platforms/phone/screens/auth/register.tsx");
		expect(phone).toContain('textContentType="newPassword"');
		expect(phone).toContain("t().passwordMinHint(REGISTER_PASSWORD_MIN_LENGTH)");

		const tv = compactSource("src/platforms/tv/screens/auth/register.tsx");
		expect(tv).toContain('textContentType="newPassword"');
		expect(tv).toContain("t().passwordMinHint(REGISTER_PASSWORD_MIN_LENGTH)");
	});

	test("connect blocks an empty server address", () => {
		const hook = compactSource("src/common/features/session/use-connect-screen.ts");
		expect(hook).toContain("constcanSubmit=url.trim().length>0;");
		expect(hook).toContain("if(!canSubmit)returnPromise.resolve();");

		expect(compactSource("src/platforms/phone/screens/connect.tsx")).toContain("disabled={!canSubmit}");
		expect(compactSource("src/platforms/tv/screens/connect.tsx")).toContain("disabled={connecting||!canSubmit}");
	});
});

describe("playlist editor", () => {
	test("the hook blocks invalid names and surfaces save failures as a field error", () => {
		const hook = compactSource("src/common/features/playlists/use-playlists-screen.ts");
		expect(hook).toContain("canSavePlaylistName(name)");
		expect(hook).toContain("constcanSave=canSavePlaylistName(name)&&!busy;");
		expect(hook).toContain("setError(translateError(saveError))");
		expect(hook).toContain(
			"return{query,playlists,editor,name,setName,error,deleting,setDeleting,openCreate,openRename,closeEditor,saveEditor,confirmDelete,busy,canSave,deletePending:deletePlaylist.isPending,};",
		);
	});

	test("both name dialogs cap input at the schema limit and render the error beside the field", () => {
		const phone = compactSource("src/platforms/phone/screens/playlists/index.tsx");
		expect(phone).toContain("maxLength={PLAYLIST_NAME_MAX_LENGTH}");
		expect(phone).toContain('{error?<AppTextvariant="error">{error}</AppText>:null}');
		expect(phone).toContain("disabled={!canSave}");

		const tv = compactSource("src/platforms/tv/screens/playlists/index.tsx");
		expect(tv).toContain("maxLength={PLAYLIST_NAME_MAX_LENGTH}");
		expect(tv).toContain('<TvTextvariant="caption"color={tvColors.danger}>{error}</TvText>');
		expect(tv).toContain("disabled={!canSave}");
	});
});
