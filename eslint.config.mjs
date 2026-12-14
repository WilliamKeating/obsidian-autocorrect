import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
	globalIgnores([
		"node_modules", "test", "main.js", "*.mjs", "scripts", "playwright.config.ts",
		"e2e", "*.test.ts", "test-results", "playwright-report",
	]),
	...obsidianmd.configs.recommended,
	{ languageOptions: { parserOptions: { projectService: true } } },
]);
