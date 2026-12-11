import { isNewerVersion } from "../src/common/features/app-update/version";

const TAG_PATTERN = /^v(\d+\.\d+\.\d+)$/;

export interface ReleaseCheckInput {
	tag: string;
	packageVersion: string;
	existingTags: string[];
}

export function checkRelease({ tag, packageVersion, existingTags }: ReleaseCheckInput): string[] {
	const match = TAG_PATTERN.exec(tag);
	if (match === null) return [`Tag "${tag}" must look like v<MAJOR>.<MINOR>.<PATCH>.`];
	const version = match[1];
	const errors: string[] = [];
	if (version !== packageVersion) {
		errors.push(`package.json has version ${packageVersion}, but the tag is ${tag}. Bump package.json before tagging.`);
	}
	const previous = existingTags.filter((existing) => existing !== tag && TAG_PATTERN.test(existing));
	const highest = previous
		.map((existing) => existing.slice(1))
		.reduce<string | null>((best, candidate) => (best === null || isNewerVersion(candidate, best) ? candidate : best), null);
	if (highest !== null && !isNewerVersion(version, highest)) {
		errors.push(`${tag} is not newer than the latest existing release v${highest}. Bump the version.`);
	}
	return errors;
}

async function readPackageVersion(): Promise<string> {
	const manifest: unknown = await Bun.file(new URL("../package.json", import.meta.url)).json();
	if (typeof manifest !== "object" || manifest === null || !("version" in manifest) || typeof manifest.version !== "string") {
		throw new Error("package.json has no string version field");
	}
	return manifest.version;
}

async function listGitTags(): Promise<string[]> {
	const child = Bun.spawn(["git", "tag", "--list", "v*"], { stdout: "pipe", stderr: "inherit" });
	const output = await new Response(child.stdout).text();
	const code = await child.exited;
	if (code !== 0) throw new Error("git tag --list failed");
	return output
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0);
}

async function main(): Promise<void> {
	const tag = process.argv.at(2);
	if (tag === undefined) {
		process.stderr.write("Usage: bun run release:check <tag>\n");
		process.exitCode = 2;
		return;
	}
	const errors = checkRelease({
		tag,
		packageVersion: await readPackageVersion(),
		existingTags: await listGitTags(),
	});
	if (errors.length > 0) {
		for (const error of errors) process.stderr.write(`::error::${error}\n`);
		process.exitCode = 1;
		return;
	}
	process.stdout.write(`${tag} is a valid release: version bumped and newer than every existing tag.\n`);
}

if (import.meta.main) await main();
