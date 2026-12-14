import { vi } from "vitest";

export class Plugin {
	registerEditorExtension() {}
	addCommand() {}
	addSettingTab() {}
	loadData() {}
}

export class PluginSettingTab {}
export const requestUrl = vi.fn();
export const notice = vi.fn();
export class Notice {
	constructor(message) { notice(message); }
}
