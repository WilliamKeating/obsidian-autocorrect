import { vi } from "vitest";

export class Plugin {
	constructor(app) { this.app = app; }
	saveData = vi.fn();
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

export const requireApiVersion = vi.fn(() => true);
export class SecretComponent {
	setValue(name) { this.name = name; return this; }
	onChange(fn) { this.change = fn; return this; }
}
