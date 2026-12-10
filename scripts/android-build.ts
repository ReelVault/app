import { accessSync, constants, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const ANDROID_DIR = join(ROOT, "android");
const DEFAULT_ARCHITECTURE = "arm64-v8a";
const DEV_SERVER_PORT = "8081";
const NATIVE_ACCESS_FLAG = "--enable-native-access=ALL-UNNAMED";
const NATIVE_ACCESS_FROM_JAVA = 22;
const JAVA_VERSION_PATTERN = /version "(\d+)/;
const RELEASE_SIGNING_PROPERTIES = ["RELEASE_STORE_FILE", "RELEASE_STORE_PASSWORD", "RELEASE_KEY_ALIAS", "RELEASE_KEY_PASSWORD"] as const;

type Variant = "release" | "debug";
type Mode = Variant | "run";

function parseMode(argument: string | undefined): Mode {
	if (argument === "release" || argument === "debug" || argument === "run") return argument;
	throw new Error(`Unknown mode "${argument ?? ""}". Use "release", "debug" or "run".`);
}

function defaultSdkPath(): string {
	if (process.platform === "win32") {
		return join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "Android", "Sdk");
	}
	if (process.platform === "darwin") return join(homedir(), "Library", "Android", "sdk");
	return join(homedir(), "Android", "Sdk");
}

function isWritableDirectory(path: string): boolean {
	try {
		accessSync(path, constants.W_OK);
		return statSync(path).isDirectory();
	} catch {
		return false;
	}
}

function resolveSdkPath(): string | undefined {
	const configured = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
	if (configured !== undefined && isWritableDirectory(configured)) return configured;
	const fallback = defaultSdkPath();
	if (isWritableDirectory(fallback)) return fallback;
	return configured !== undefined && existsSync(configured) ? configured : undefined;
}

function writeLocalProperties(sdkPath: string): void {
	const escaped = sdkPath.replaceAll("\\", "\\\\").replaceAll(":", "\\:");
	writeFileSync(join(ANDROID_DIR, "local.properties"), `sdk.dir=${escaped}\n`);
}

function isSet(value: string | undefined): boolean {
	return value !== undefined && value.trim() !== "";
}

function gradlePropertiesSigningProperties(): ReadonlySet<string> {
	const path = join(ANDROID_DIR, "gradle.properties");
	if (!existsSync(path)) return new Set();
	const keys = new Set<string>();
	for (const rawLine of readFileSync(path, "utf8").split("\n")) {
		const line = rawLine.trim();
		if (line === "" || line.startsWith("#")) continue;
		const separator = line.indexOf("=");
		if (separator <= 0) continue;
		if (line.slice(separator + 1).trim() === "") continue;
		keys.add(line.slice(0, separator).trim());
	}
	return keys;
}

function assertReleaseSigningConfigured(): void {
	const fromGradleProperties = gradlePropertiesSigningProperties();
	const missing = RELEASE_SIGNING_PROPERTIES.filter(
		(name) => !(isSet(process.env[`ORG_GRADLE_PROJECT_${name}`]) || isSet(process.env[name]) || fromGradleProperties.has(name)),
	).map((name) => `ORG_GRADLE_PROJECT_${name}`);
	if (missing.length === 0) return;
	throw new Error(
		`Release signing is not configured (missing: ${missing.join(", ")}). Refusing to build a release APK without a release keystore instead of falling back to the debug keystore. Set ORG_GRADLE_PROJECT_RELEASE_STORE_FILE, ORG_GRADLE_PROJECT_RELEASE_STORE_PASSWORD, ORG_GRADLE_PROJECT_RELEASE_KEY_ALIAS and ORG_GRADLE_PROJECT_RELEASE_KEY_PASSWORD (see scripts/create-release-keystore.sh), or build the debug variant with bun run build:android:dev-client.`,
	);
}

async function javaMajorVersion(): Promise<number | undefined> {
	const javaHome = process.env.JAVA_HOME;
	const javaBinary = javaHome === undefined ? "java" : join(javaHome, "bin", process.platform === "win32" ? "java.exe" : "java");
	try {
		const child = Bun.spawn([javaBinary, "-version"], { stdout: "ignore", stderr: "pipe" });
		const output = await new Response(child.stderr).text();
		await child.exited;
		const match = JAVA_VERSION_PATTERN.exec(output);
		return match === null ? undefined : Number(match[1]);
	} catch {
		return undefined;
	}
}

async function buildEnvironment(sdkPath: string | undefined): Promise<Record<string, string>> {
	const environment: Record<string, string> = Object.fromEntries(
		Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
	);
	if (sdkPath !== undefined) {
		environment.ANDROID_HOME = sdkPath;
		environment.ANDROID_SDK_ROOT = sdkPath;
	}
	for (const name of RELEASE_SIGNING_PROPERTIES) {
		const plain = environment[name];
		if (!isSet(environment[`ORG_GRADLE_PROJECT_${name}`]) && isSet(plain)) {
			environment[`ORG_GRADLE_PROJECT_${name}`] = plain;
		}
	}
	const major = await javaMajorVersion();
	const existing = process.env.JAVA_TOOL_OPTIONS;
	if (major !== undefined && major >= NATIVE_ACCESS_FROM_JAVA && !existing?.includes(NATIVE_ACCESS_FLAG)) {
		environment.JAVA_TOOL_OPTIONS = [existing, NATIVE_ACCESS_FLAG].filter((part) => part !== undefined && part !== "").join(" ");
	}
	return environment;
}

function gradleCommand(): string[] {
	if (process.platform === "win32") return ["cmd.exe", "/c", join(ANDROID_DIR, "gradlew.bat")];
	return [join(ANDROID_DIR, "gradlew")];
}

function gradleArguments(variant: Variant): string[] {
	const architecture = process.env.ANDROID_ARCHS ?? DEFAULT_ARCHITECTURE;
	const task = variant === "release" ? "app:assembleRelease" : "app:assembleDebug";
	const extra = variant === "debug" ? [`-PreactNativeDevServerPort=${DEV_SERVER_PORT}`] : [];
	return [
		task,
		"-x",
		"lint",
		"-x",
		"test",
		"--configure-on-demand",
		"--build-cache",
		`-PreactNativeArchitectures=${architecture}`,
		...extra,
	];
}

function runInherited(command: string[], cwd: string, environment: Record<string, string>): Promise<number> {
	const child = Bun.spawn(command, { cwd, env: environment, stdin: "inherit", stdout: "inherit", stderr: "inherit" });
	return child.exited;
}

async function ensureNativeProject(environment: Record<string, string>): Promise<void> {
	if (existsSync(ANDROID_DIR)) return;
	const exitCode = await runInherited(
		[process.execPath, "x", "expo", "prebuild", "--platform", "android", "--no-install"],
		ROOT,
		environment,
	);
	if (exitCode !== 0) throw new Error(`expo prebuild failed with exit code ${exitCode}`);
}

async function main(): Promise<number> {
	const mode = parseMode(process.argv[2]);
	if (mode === "release") assertReleaseSigningConfigured();
	const sdkPath = resolveSdkPath();
	if (sdkPath === undefined) {
		process.stderr.write(`Android SDK not found. Set ANDROID_HOME to your SDK folder (default: ${defaultSdkPath()}).\n`);
	}
	const environment = await buildEnvironment(sdkPath);
	await ensureNativeProject(environment);
	if (sdkPath !== undefined) writeLocalProperties(sdkPath);
	if (mode === "run") return runInherited([process.execPath, "x", "expo", "run:android"], ROOT, environment);
	const exitCode = await runInherited([...gradleCommand(), ...gradleArguments(mode)], ANDROID_DIR, environment);
	if (exitCode === 0) {
		const output = mode === "release" ? "app/build/outputs/apk/release/app-release.apk" : "app/build/outputs/apk/debug/app-debug.apk";
		process.stdout.write(`APK: ${join(ANDROID_DIR, output)}\n`);
	}
	return exitCode;
}

process.exit(await main());
