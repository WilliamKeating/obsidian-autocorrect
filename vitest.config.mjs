import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
	// The npm package ships declarations only.
	resolve: { alias: { obsidian: fileURLToPath(new URL("./test/obsidian.mjs", import.meta.url)) } },
	test: { include: ["*.test.ts"] },
});
