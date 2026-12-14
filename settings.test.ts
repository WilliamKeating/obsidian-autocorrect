import { beforeEach, describe, expect, it, vi } from "vitest";
import Autocorrect from "./main.ts";
import { requestUrl as request, notice, requireApiVersion } from "./test/obsidian.mjs";

async function load(data: unknown = {}, preference: unknown = null) {
	const app = {
		loadLocalStorage: vi.fn(() => preference), saveLocalStorage: vi.fn(),
		secretStorage: { getSecret: vi.fn(() => "gsk_example") },
	};
	const plugin = new Autocorrect(app as never, {} as never);
	vi.spyOn(plugin, "loadData").mockResolvedValue(data);
	const tab = vi.spyOn(plugin, "addSettingTab");
	await plugin.onload();
	return { plugin, app, rows: tab.mock.calls[0][0].getSettingDefinitions() };
}

beforeEach(() => {
	vi.clearAllMocks();
	requireApiVersion.mockReturnValue(true);
});

describe("settings and optional review", () => {
	it("uses offline defaults for malformed settings containers", async () => {
		for (const saved of [null, [], "settings"]) {
			const { plugin } = await load(saved);
			expect(plugin.settings.automatic_correction).toBe(true);
			expect(plugin.mode).toBe("off");
		}
	});

	it("ignores damaged settings and unknown keys", async () => {
		const { plugin } = await load({
			api_key: 42, ignored_words: null, correction_delay_ms: -1,
			status_notices: "false", automatic_correction: false, unknown: true,
		});
		expect(plugin.settings).toMatchObject({
			ignored_words: "", correction_delay_ms: 1200,
			status_notices: false, automatic_correction: false,
		});
		expect(plugin.settings).not.toHaveProperty("unknown");
	});

	it("does not reuse an old API key or enable review from synced settings", async () => {
		const { plugin, rows, app } = await load({ api_key: "gsk_old", mode: "automatic", secretName: "foo" });
		expect(rows.some(row => row.name === "Personal words")).toBe(true);
		expect(rows.some(row => row.name === "Groq review")).toBe(true);
		expect(plugin.settings).not.toHaveProperty("api_key");
		expect(plugin.reviewEnabled(true)).toBe(false);
		expect(await plugin.getLLMResponse("teh", true)).toBeNull();
		expect(request).not.toHaveBeenCalled();
		expect(app.secretStorage.getSecret).not.toHaveBeenCalled();
	});

	it("keeps the spelling command local on older versions of Obsidian", async () => {
		requireApiVersion.mockReturnValue(false);
		const { rows, app } = await load();
		expect(rows.map(row => row.name)).toEqual(["Automatic correction", "Correct on Enter", "Personal words"]);
		expect(app.loadLocalStorage).not.toHaveBeenCalled();
	});

	it("honors command-only consent and never saves a raw key in plugin data", async () => {
		const { plugin, app } = await load();
		plugin.setReview("manual", "review-key");
		expect(app.saveLocalStorage).toHaveBeenCalledWith("inline-autocorrect:groq", { mode: "manual", secretName: "review-key" });
		expect(await plugin.getLLMResponse("teh", false)).toBeNull();
		expect(request).not.toHaveBeenCalled();
		request.mockResolvedValueOnce({ json: { choices: [{
			finish_reason: "stop", message: { content: '{"corrected":"the"}' },
		}] } });
		expect(await plugin.getLLMResponse("teh", true)).toBe("the");
		const params = request.mock.calls[0][0];
		expect(params.url).toBe("https://api.groq.com/openai/v1/chat/completions");
		expect(JSON.parse(params.body)).toMatchObject({
			reasoning_effort: "low", include_reasoning: false,
			response_format: { type: "json_schema", json_schema: { strict: true } },
		});
		await plugin.saveSettings();
		expect(JSON.stringify(vi.mocked(plugin.saveData).mock.calls)).not.toContain("gsk_example");
		plugin.setReview("off", "review-key");
		await plugin.getLLMResponse("teh", true);
		expect(request).toHaveBeenCalledTimes(1);
	});

	it("does not send another provider's key to Groq", async () => {
		const { plugin, app } = await load({}, { mode: "automatic", secretName: "key" });
		app.secretStorage.getSecret.mockReturnValue("sk-or-example");
		await plugin.getLLMResponse("teh", true);
		expect(request).not.toHaveBeenCalled();
	});

	it("drops incomplete provider replies and backs off after errors", async () => {
		const { plugin } = await load({}, { mode: "automatic", secretName: "review-key" });
		request.mockResolvedValueOnce({ json: { choices: [{
			finish_reason: "length", message: { content: '{"corrected":"the"}' },
		}] } }).mockRejectedValueOnce(new Error("offline"));
		expect(await plugin.getLLMResponse("teh", false)).toBeNull();
		expect(await plugin.getLLMResponse("teh", false)).toBeNull();
		expect(await plugin.getLLMResponse("teh", false)).toBeNull();
		expect(request).toHaveBeenCalledTimes(2);
		expect(notice).toHaveBeenCalledTimes(1);
	});
});
