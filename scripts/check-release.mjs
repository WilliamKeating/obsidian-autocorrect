import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = file => readFileSync(file, "utf8");
const manifest = JSON.parse(read("manifest.json"));
const { id, name, version, minAppVersion, description } = manifest;
const semver = /^\d+\.\d+\.\d+$/;

assert.match(id, /^[a-z]+(-[a-z]+)*$/);
assert.doesNotMatch(id, /obsidian|plugin$/);
assert.doesNotMatch(name, /obsidian|\bplugin\b/i);
assert.match(version, semver);
assert.match(minAppVersion, semver);
assert.equal(JSON.parse(read("package.json")).version, version, "package and manifest versions differ");
assert.equal(JSON.parse(read("versions.json"))[version], minAppVersion, "Update versions.json");
assert.ok(description.length <= 250 && description.endsWith("."), "Invalid description");
assert.ok(read("README.md").includes(name), "README must identify the plugin");
assert.ok(read("LICENSE").startsWith("MIT License"));
assert.ok(read("main.js").includes(read("spelling/NOTICE.txt").trim()), "Missing data credits");
if (process.env.GITHUB_REF_TYPE === "tag") {
	assert.equal(process.env.GITHUB_REF_NAME, version, "Release tag must match manifest.version exactly");
}
console.log(`Verified ${name} ${version} (${id})`);
