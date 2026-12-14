import { describe, expect, it, vi } from "vitest";
import Autocorrect from "./main.ts";

import { requestUrl as request, notice } from "./test/obsidian.mjs";

async function load(data: unknown) {
	const plugin = new Autocorrect({} as never, {} as never);
	vi.spyOn(plugin, "loadData").mockResolvedValue(data);
	const tab = vi.spyOn(plugin, "addSettingTab");
	await plugin.onload();
	return { plugin, rows: tab.mock.calls[0][0].getSettingDefinitions() };
}

describe("settings and optional review", () => {
	it("ignores damaged settings and unknown keys", async () => {
		const { plugin } = await load({
			api_key: 42, ignored_words: null, correction_delay_ms: -1,
			status_notices: "false", automatic_correction: false, unknown: true,
		});
		expect(plugin.settings).toMatchObject({
			api_key: "", ignored_words: "", correction_delay_ms: 1200,
			status_notices: false, automatic_correction: false,
		});
		expect(plugin.settings).not.toHaveProperty("unknown");
	});

	it("exposes personal words and masks the key in the settings control", async () => {
		const { rows } = await load({ api_key: "fake-test-key" });
		expect(rows.some(row => row.name === "Personal words")).toBe(true);
		const key = rows.find(row => row.name === "Groq API key");
		const input = {
			inputEl: { type: "text" },
			setPlaceholder: vi.fn().mockReturnThis(),
			setValue: vi.fn().mockReturnThis(),
			onChange: vi.fn(),
		};
		if (!key || !("render" in key) || !key.render) throw new Error("Missing key control");
		key.render({ addText: (fn: (control: typeof input) => void) => fn(input) } as never, {} as never);
		expect(input.inputEl.type).toBe("password");
		expect(input.setValue).toHaveBeenCalledWith("fake-test-key");
	});

	it("drops incomplete provider replies and backs off after errors", async () => {
		const { plugin } = await load({ api_key: "fake-test-key" });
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
