import { Browser, chromium, expect, test } from "@playwright/test";
import { spawn, type ChildProcessWithoutNullStreams } from "child_process";
import { cp, mkdir, mkdtemp, rm, writeFile } from "fs/promises";
import os from "os";
import path from "path";

const PLUGIN_ID = "inline-autocorrect";
const COMMAND_ID = `${PLUGIN_ID}:autocorrect-current-line`;

test.skip(
	!process.env.OBSIDIAN_PATH,
	"Set OBSIDIAN_PATH to an Obsidian desktop executable to run E2E tests."
);

test("Autocorrect in a temporary Obsidian vault", async () => {
	test.setTimeout(120_000);

	const root = await mkdtemp(path.join(os.tmpdir(), "obsidian-autocorrect-e2e-"));
	const vault = path.join(root, "Notes");
	const pluginDir = path.join(vault, ".obsidian", "plugins", PLUGIN_ID);
	const notePath = path.join(vault, "Inline Autocorrect.md");
	const xdgConfigHome = path.join(root, "xdg-config");
	const obsidianConfigDir = path.join(xdgConfigHome, "obsidian");
	const repoRoot = path.resolve(__dirname, "..");
	let obsidian: ChildProcessWithoutNullStreams | null = null;
	let browser: Browser | null = null;

	await mkdir(pluginDir, { recursive: true });
	await cp(path.join(repoRoot, "main.js"), path.join(pluginDir, "main.js"));
	await cp(path.join(repoRoot, "manifest.json"), path.join(pluginDir, "manifest.json"));
	await writeFile(notePath, "teh quick brown fox", "utf8");
	await writeFile(
		path.join(vault, ".obsidian", "community-plugins.json"),
		JSON.stringify([PLUGIN_ID]),
		"utf8"
	);
	await writeFile(
		path.join(vault, ".obsidian", "app.json"),
		JSON.stringify({
			safeMode: false,
		}),
		"utf8"
	);
	await writeFile(
		path.join(pluginDir, "data.json"),
		JSON.stringify({
			api_key: "",
			automatic_correction: false,
			correct_on_enter: false,
			status_notices: false,
			model: "openai/gpt-oss-120b",
		}),
		"utf8"
	);
	await mkdir(obsidianConfigDir, { recursive: true });
	await writeFile(
		path.join(obsidianConfigDir, "obsidian.json"),
		JSON.stringify({
			updateDisabled: true,
			vaults: {
				e2e: {
					path: vault,
					ts: Date.now(),
					open: true,
				},
			},
		}),
		"utf8"
	);
	await writeFile(
		path.join(obsidianConfigDir, "e2e.json"),
		JSON.stringify({
			path: vault,
			open: true,
		}),
		"utf8"
	);

	try {
		console.log("Launching Obsidian test process");
		obsidian = spawn(process.env.OBSIDIAN_PATH as string, [
			vault,
			`--user-data-dir=${obsidianConfigDir}`,
			"--remote-debugging-port=0",
			// Only the disposable test profile uses a mock macOS Keychain.
			...(process.platform === "darwin" ? ["--use-mock-keychain"] : []),
			...(process.platform === "linux" ? ["--no-sandbox"] : []),
			"--disable-gpu",
		], {
			detached: true,
			env: {
				...process.env,
				XDG_CONFIG_HOME: xdgConfigHome,
				HOME: root,
			},
		});
		const endpoint = await waitForCdp(obsidian);
		browser = await chromium.connectOverCDP(endpoint, { timeout: 45_000 });
		const context = browser.contexts()[0] ?? (await browser.newContext());
		const page =
			context.pages()[0] ??
			(await context.waitForEvent("page", { timeout: 30_000 }));
		page.on("console", (message) =>
			console.log(`Obsidian console ${message.type()}: ${message.text()}`)
		);
		page.on("pageerror", (error) =>
			console.error(`Obsidian page error: ${error.message}`)
		);

		await page.waitForFunction(() => Boolean(window.app?.workspace), undefined, {
			timeout: 30_000,
		});

		await page.evaluate(async (id) => {
			const plugins = window.app.plugins;
			await plugins.setEnable?.(true);
			await plugins.loadManifests?.();
			await plugins.enablePluginAndSave?.(id);
			await plugins.enablePlugin?.(id);
			if (!plugins.plugins?.[id]) {
				await plugins.loadPlugin?.(id);
			}
		}, PLUGIN_ID);
		await page.waitForFunction(
			(id) => Boolean(window.app?.plugins?.plugins?.[id]),
			PLUGIN_ID,
			{ timeout: 30_000 }
		);
		console.log("Plugin loaded");

		await page.evaluate(async ({ commandId }) => {
			await new Promise<void>((resolve) =>
				window.app.workspace.onLayoutReady(resolve)
			);
			const file = window.app.vault.getAbstractFileByPath("Inline Autocorrect.md");
			if (!file) {
				throw new Error("E2E note was not found in the test vault.");
			}

			const leaf = window.app.workspace.getLeaf(true);
			await leaf.openFile(file);
			const editor = window.app.workspace.activeEditor?.editor;
			if (!editor) {
				throw new Error("No active Markdown editor is available.");
			}

			editor.setCursor({ line: 0, ch: editor.getLine(0).length });
			await window.app.commands.executeCommandById(commandId);
		}, { commandId: COMMAND_ID });
		console.log("Command executed");

		await expect
			.poll(async () =>
				page.evaluate(() => window.app.workspace.activeEditor?.editor?.getLine(0))
			)
			.toBe("the quick brown fox");

		await page.bringToFront();
		const setNote = async (text: string, line = 0) => {
			await page.evaluate(({ text, line }) => {
				const editor = window.app.workspace.activeEditor.editor;
				editor.setValue(text);
				editor.setCursor({ line, ch: editor.getLine(line).length });
				editor.focus();
			}, { text, line });
			await page.waitForFunction(() => {
				const editor = window.app.workspace.activeEditor?.editor;
				editor?.focus();
				return editor?.cm.hasFocus;
			}, undefined, { timeout: 5000 });
		};
		// Feed the real editor input transactions so a startup dialog or the OS
		// spellchecker can't intercept keystrokes sent by the test harness.
		const type = (insert: string, remove = 0) => page.evaluate(({ insert, remove }) => {
			const cm = window.app.workspace.activeEditor.editor.cm;
			cm.focus();
			const to = cm.state.selection.main.head;
			const from = to - remove;
			cm.dispatch({
				changes: { from, to, insert }, selection: { anchor: from + insert.length },
				userEvent: remove ? "delete.backward" : "input.type",
			});
		}, { insert, remove });
		const note = () => page.evaluate(() => window.app.workspace.activeEditor.editor.getValue());
		const run = () => page.evaluate(id => { window.app.commands.executeCommandById(id); }, COMMAND_ID);

		await test.step("Manual edits preserve protected Markdown and hard breaks", async () => {
			const mixed = "- [ ] **teh** [[teh]] #teh `teh` $teh$ [teh](https://teh.net) freind  ";
			await setNote(mixed);
			await run();
			expect(await note()).toBe(mixed.replace("**teh**", "**the**").replace("freind", "friend"));
			const blocks = "---\ntitle: teh\n---\n~~~js\nconst teh = 1;\n~~~\n%%\nteh remark\n%%\n$$\nteh\n$$\n# teh";
			for (const line of [1, 4, 7, 10, 12]) {
				await setNote(blocks, line);
				await run();
				expect(await note()).toBe(blocks);
			}
		});

		await test.step("Typing, undo, ignored words and Enter without a key", async () => {
			await page.evaluate(id => {
				const settings = window.app.plugins.plugins[id].settings;
				settings.automatic_correction = true;
				settings.correct_on_enter = true;
				settings.ignored_words = "wiht";
			}, PLUGIN_ID);
			await setNote("Write ");
			await type("sentnce");
			await expect.poll(note).toBe("Write sentnce");
			await type(" ");
			await expect.poll(note).toBe("Write sentence ");
			// Confirm that our plugin, rather than system spellcheck, made the edit.
			expect(await page.evaluate(id =>
				[...window.app.plugins.plugins[id].sessions].some(
					session => session.applied.get("sentnce") === "sentence"
				), PLUGIN_ID)).toBe(true);
			await page.evaluate(() => window.app.workspace.activeEditor.editor.undo());
			await expect.poll(note).toBe("Write sentnce ");
			for (const part of ["sentnce ", "wiht ", "teh,", " actully"]) await type(part);
			await page.evaluate(() => window.app.workspace.activeEditor.editor.exec("newlineAndIndent"));
			await expect.poll(note).toBe("Write sentnce sentnce wiht the, actually\n");
			await type("next");
			await expect.poll(note).toBe("Write sentnce sentnce wiht the, actually\nnext");
		});

		await test.step("Use only the masked line and discard a stale Groq result", async () => {
			await page.evaluate(id => {
				const plugin = window.app.plugins.plugins[id];
				plugin.setReview("manual", "test-only");
				plugin.settings.automatic_correction = false;
				plugin.getLLMResponse = async (text: string) => {
					window.reviewInput = text;
					return text.replace("alternitive", "alternative");
				};
			}, PLUGIN_ID);
			await setNote("An alternitive [[Private]] and `secret`  ");
			await run();
			await expect.poll(note).toBe("An alternative [[Private]] and `secret`  ");
			expect(await page.evaluate(() => window.reviewInput)).not.toMatch(/Private|secret/);

			await page.evaluate(id => {
				window.app.plugins.plugins[id].getLLMResponse = () =>
					new Promise(resolve => { window.respond = resolve; });
			}, PLUGIN_ID);
			await setNote("An alternitive");
			await run();
			await page.waitForFunction(() => typeof window.respond === "function");
			await type(" draft");
			await page.evaluate(() => window.respond("An alternative"));
			expect(await note()).toBe("An alternitive draft");

			// Returning to identical text must not revive a stale request.
			await setNote("An alternitive");
			await run();
			await type("s");
			await type("", 1);
			await page.evaluate(() => window.respond("An alternative"));
			expect(await note()).toBe("An alternitive");
		});

		await test.step("Delayed review waits for a completed word", async () => {
			await page.evaluate(id => {
				const plugin = window.app.plugins.plugins[id];
				plugin.setReview("automatic", "test-only");
				plugin.settings.automatic_correction = true;
				// Complete this check before external spelling tools can act.
				plugin.settings.correction_delay_ms = 10;
				window.calls = [];
				plugin.getLLMResponse = async (text: string) => {
					window.calls.push(text);
					return text.replace("alternitive", "alternative");
				};
			}, PLUGIN_ID);
			await setNote("Try an ");
			await type("alternitive");
			await page.waitForTimeout(50);
			expect(await note()).toBe("Try an alternitive");
			expect(await page.evaluate(() => window.calls)).toEqual([]);
			await type(" ");
			await expect.poll(note).toBe("Try an alternative ");
			expect(await page.evaluate(() => window.calls)).toEqual(["Try an alternitive"]);
		});

		await page.evaluate(id => {
			const plugin = window.app.plugins.plugins[id];
			plugin.settings.correction_delay_ms = 1200;
			plugin.settings.ignored_words = "Maya, Everfern";
			plugin.setReview("off", "");
		}, PLUGIN_ID);
		if (process.env.LISTING_SCREENSHOTS) {
			await page.setViewportSize({ width: 1200, height: 800 });
			await page.evaluate(() => window.app.workspace.leftSplit.collapse());
			await setNote([
				"Fix typos as you type. No account or internet connection needed.",
				"",
				"## What you type",
				"`I recieved teh notes from [[Maya]].`",
				"",
				"## What stays in your note",
				"I recieved teh notes from [[Maya]].",
				"",
				"## Keep the words you meant",
				"- **Undo** a fix to keep your spelling for this session.",
				"- Add names like **Everfern** to **Personal words** to keep them every time.",
				"- Use **Autocorrect current line** to check pasted text.",
				"",
			].join("\n"), 6);
			await run();
			await expect.poll(note).toContain("I received the notes from [[Maya]].");
			await page.evaluate(() => window.app.workspace.activeEditor.editor.setCursor({line: 12, ch: 0}));
			await page.evaluate(() => document.fonts.ready);
			await page.waitForTimeout(350);
			await page.screenshot({ path: "test-results/inline-autocorrect.png", scale: "css" });
		}

		await test.step("Show personal words and optional Groq review in settings", async () => {
			await page.evaluate(async id => {
				await window.app.setting.open();
				await window.app.setting.openTabById(id);
			}, PLUGIN_ID);
			await page.waitForTimeout(700);
			for (const [index, surface] of context.pages().entries()) {
				console.log("Settings surface", index, (await surface.locator("body").innerText()).slice(-1400));
				await surface.screenshot({ path: `test-results/window-${index}.png`, scale: "css" });
			}
			// Desktop versions may give Settings its own window.
			await expect.poll(async () => {
				for (const surface of context.pages()) {
					const personal = surface.getByText("Personal words", { exact: true });
					if (await personal.first().isVisible()) {
						return surface.getByText("Groq API key", { exact: true }).count();
					}
				}
				return 0;
			}).toBe(1);
			if (process.env.LISTING_SCREENSHOTS) {
				for (const surface of context.pages()) {
					if (!await surface.getByText("Personal words", { exact: true }).first().isVisible()) continue;
					await surface.setViewportSize({ width: 1200, height: 800 });
					await surface.waitForTimeout(350);
					await surface.screenshot({ path: "test-results/settings.png", scale: "css" });
				}
			}
		});
	} finally {
		if (browser) {
			await browser.close().catch(() => undefined);
		}
		if (obsidian?.pid) {
			try {
				process.kill(-obsidian.pid, "SIGKILL");
			} catch {
				obsidian.kill("SIGKILL");
			}
		} else if (obsidian && !obsidian.killed) {
			obsidian.kill("SIGKILL");
		}
		await rm(root, { recursive: true, force: true });
	}
});

// Use only the endpoint reported by this test process. A fixed port can
// connect to another app or a different vault if it is already in use.
function waitForCdp(child: ChildProcessWithoutNullStreams): Promise<string> {
	return new Promise((resolve, reject) => {
		const timeout = setTimeout(() => reject(new Error("Obsidian startup timed out")), 45000);
		const fail = () => {
			clearTimeout(timeout);
			reject(new Error("Obsidian exited before the test could connect"));
		};
		child.once("error", fail);
		child.once("exit", fail);
		let output = "";
		const listen = (data: Buffer) => {
			output = (output + data.toString()).slice(-4096);
			const match = output.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[a-f0-9-]{36})/i);
			if (match) {
				clearTimeout(timeout);
				child.off("exit", fail);
				child.stdout.off("data", listen);
				child.stderr.off("data", listen);
				resolve(match[1]);
			}
		};
		child.stdout.on("data", listen);
		child.stderr.on("data", listen);
	});
}
