import {
	App, Editor, Notice, Plugin, PluginSettingTab, Setting, SecretComponent, editorInfoField, requestUrl, requireApiVersion,
} from "obsidian";
import { isolateHistory } from "@codemirror/commands";
import { ensureSyntaxTree } from "@codemirror/language";
import { Line, Transaction } from "@codemirror/state";
import { EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import {
	Edit, instructions, localEdits, shouldCorrectLine, parseCorrectionResponse, remoteEdits, reviewText,
} from "./correction";

const DEFAULT_SETTINGS = {
	status_notices: false,
	automatic_correction: true,
	correct_on_enter: true,
	correction_delay_ms: 1200,
	model: "openai/gpt-oss-120b",
	ignored_words: "",
};

type ReviewMode = "off" | "manual" | "automatic";
const REVIEW_PREFERENCE = "inline-autocorrect:groq";

function isSettingsRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Only remember consent and a secret name on this device, scoped to the vault.
// Neither a copied data.json nor a synced API key can turn on network access.
export default class AutoCorrecter extends Plugin {
	settings: typeof DEFAULT_SETTINGS;
	sessions = new Set<TypingSession>();
	epoch = 0;
	private retryAfter = 0;
	mode: ReviewMode = "off";
	secretName = "";

	reviewEnabled(manual: boolean) {
		return this.secretName !== "" &&
			(this.mode === "automatic" || (manual && this.mode === "manual"));
	}

	setReview(mode: ReviewMode, secretName: string) {
		if (!requireApiVersion("1.11.4")) return;
		this.mode = mode;
		this.secretName = secretName;
		this.app.saveLocalStorage(REVIEW_PREFERENCE, { mode, secretName });
		this.invalidateReviews();
	}

	async onload() {
		const saved: unknown = await this.loadData();
		this.settings = { ...DEFAULT_SETTINGS };
		if (isSettingsRecord(saved)) {
			for (const [key, value] of Object.entries(saved)) {
				if (!Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key)) continue;
				if (typeof value !== typeof DEFAULT_SETTINGS[key as keyof typeof DEFAULT_SETTINGS]) continue;
				if (key === "correction_delay_ms" && (typeof value !== "number" || !Number.isSafeInteger(value) || value < 300 || value > 2147483647)) continue;
				Object.assign(this.settings, { [key]: value });
			}
		}
		if (requireApiVersion("1.11.4")) {
			const preference: unknown = this.app.loadLocalStorage(REVIEW_PREFERENCE);
			if (preference && typeof preference === "object" && "secretName" in preference &&
				typeof preference.secretName === "string" && "mode" in preference) {
				this.secretName = preference.secretName;
				if (preference.mode === "manual" || preference.mode === "automatic") this.mode = preference.mode;
			}
		}
		this.registerEditorExtension(ViewPlugin.define(view => new TypingSession(view, this)));
		this.addCommand({
			id: "autocorrect-current-line",
			name: "Autocorrect current line",
			editorCallback: (editor: Editor) => {
				for (const session of this.sessions) {
					if (session.info?.editor === editor) return session.manual();
				}
			},
		});
		this.addSettingTab(new AutocorrectSettingsTab(this.app, this));
	}

	onunload() {
		this.epoch++;
		for (const session of this.sessions) session.destroy();
	}

	private invalidateReviews() {
		this.epoch++;
		this.retryAfter = 0;
		for (const session of this.sessions) session.cancel();
	}

	async saveSettings() {
		this.invalidateReviews();
		await this.saveData(this.settings);
	}

	async getLLMResponse(text: string, manual: boolean): Promise<string | null> {
		if (!this.reviewEnabled(manual) || !requireApiVersion("1.11.4")) return null;
		if (!manual && Date.now() < this.retryAfter) return null;
		const key = this.app.secretStorage.getSecret(this.secretName)?.trim();
		if (!key || !key.startsWith("gsk_")) {
			if (manual) new Notice("Choose a Groq API key in Inline Autocorrect settings.");
			return null;
		}
		const epoch = this.epoch;
		const status = this.settings.status_notices ? new Notice("Checking spelling…", 10000) : null;
		try {
			const response = await requestUrl({
				method: "POST",
				url: "https://api.groq.com/openai/v1/chat/completions",
				headers: {
					"Content-Type": "application/json",
					Authorization: "Bearer " + key,
				},
				body: JSON.stringify({
					model: this.settings.model,
					messages: [
						{ role: "system", content: instructions },
						{ role: "user", content: JSON.stringify({ text }) },
					],
					temperature: 0,
					max_completion_tokens: 1024,
					...(/^openai\/gpt-oss-(20|120)b$/.test(this.settings.model) ? {
						reasoning_effort: "low",
						include_reasoning: false,
						response_format: {
							type: "json_schema",
							json_schema: {
								name: "spelling",
								strict: true,
								schema: {
									type: "object", additionalProperties: false,
									properties: { corrected: { type: "string" } },
									required: ["corrected"],
								},
							},
						},
					} : {}),
				}),
			});
			const body = response.json as { choices?: { finish_reason?: unknown; message?: { content?: unknown } }[] } | null;
			const choice = body?.choices?.[0];
			if (choice?.finish_reason !== "stop" || typeof choice.message?.content !== "string") return null;
			return parseCorrectionResponse(choice.message.content);
		} catch {
			if (epoch === this.epoch && (manual || Date.now() >= this.retryAfter)) {
				this.retryAfter = Date.now() + 60000;
				new Notice("Groq unavailable. Local spelling still works. Check your key, model or connection.");
			}
			return null;
		} finally {
			status?.hide();
		}
	}
}

// Use Obsidian's parser for multi-line constructs and the text mask for raw
// URLs, paths and unfinished markup. Skip the line if parsing is behind.
function prose(view: EditorView, line: Line): string {
	if (line.length > 10000) return "";
	const decision = shouldCorrectLine(line.text);
	if (!decision.shouldCorrect) return "";
	let text = decision.masked;
	const tree = ensureSyntaxTree(view.state, line.to, 10);
	if (!tree) return "";
	tree.iterate({
		from: line.from, to: line.to,
		enter(node) {
			if (!/frontmatter|codeblock|inline-code|comment|math|hashtag|link|blockid|header|url|html|table/i.test(node.name)) return;
			const from = Math.max(0, node.from - line.from);
			const to = Math.min(line.length, node.to - line.from);
			if (from < to) text = text.slice(0, from) + " ".repeat(to - from) + text.slice(to);
			return false;
		},
	});
	return text;
}

class TypingSession {
	private timer?: number;
	private rejected = new Set<string>();
	private applied = new Map<string, string>();
	private pending = new Map<number, Line>();

	constructor(readonly view: EditorView, private plugin: AutoCorrecter) {
		plugin.sessions.add(this);
	}

	get info() { return this.view.state.field(editorInfoField, false); }

	private ready() {
		const { state, composing } = this.view;
		return this.plugin.sessions.has(this) && this.info?.file && !state.readOnly &&
			!composing && state.selection.ranges.length === 1 && state.selection.main.empty;
	}

	private ignored(manual: boolean) {
		const words = this.plugin.settings.ignored_words.toLowerCase().split(/[\s,]+/);
		return new Set(manual ? words : [...words, ...this.rejected]);
	}

	cancel() {
		this.view.dom.win.clearTimeout(this.timer);
		this.pending.clear();
	}

	destroy() {
		this.cancel();
		this.plugin.sessions.delete(this);
	}

	update(update: ViewUpdate) {
		if (!update.docChanged) return;
		if (update.transactions.some(t => t.isUserEvent("autocorrect"))) return;
		this.view.dom.win.clearTimeout(this.timer);
		// A changed line invalidates its pending review even if it is retyped
		// exactly as before. Typing on the next line can continue after Enter.
		for (const [number, original] of this.pending) {
			if (number > update.state.doc.lines || update.state.doc.line(number).text !== original.text) {
				this.pending.delete(number);
			}
		}
		if (update.transactions.some(t => t.isUserEvent("undo"))) {
			this.cancel();
			update.changes.iterChanges((from, to, _a, _b, inserted) => {
				if (inserted.length > 20) return;
				const original = inserted.toString();
				if (this.applied.get(original) === update.startState.sliceDoc(from, to)) {
					if (this.rejected.size >= 100) this.rejected.delete(Array.from(this.rejected)[0]);
					this.rejected.add(original.toLowerCase());
				}
			});
			return;
		}
		const settings = this.plugin.settings;
		const typed = update.transactions.some(t =>
			t.isUserEvent("input.type") || t.annotation(Transaction.userEvent) === "input");
		if (!typed || !settings.automatic_correction || !this.ready() || !this.view.hasFocus) return;

		const { doc, selection } = update.state;
		const head = selection.main.head;
		const current = doc.lineAt(head);
		const entered = doc.lines > update.startState.doc.lines && current.number > 1;
		if (entered && !settings.correct_on_enter) return;
		const line = entered ? doc.line(current.number - 1) : current;
		if (line.length > 10000) return;
		const before = entered ? line.length : head - line.from;
		const boundary = line.text.slice(0, before).match(/[\s.,!?;:…)"”*_~]+$/);
		const end = before - (boundary?.[0].length ?? 0);

		// Dispatch after CodeMirror finishes the input transaction.
		queueMicrotask(() => {
			if (this.view.state.doc !== doc || !this.ready() || !this.view.hasFocus ||
				!settings.automatic_correction) return;
			if (entered || boundary) this.fix(line, false, end);
			if (!this.plugin.reviewEnabled(false)) return;
			if (entered) void this.review(line.number, false, true);
			else this.timer = this.view.dom.win.setTimeout(() => void this.review(line.number, false, false),
				settings.correction_delay_ms);
		});
	}

	async manual() {
		if (!this.ready()) return;
		this.cancel();
		const { doc, selection } = this.view.state;
		const line = doc.lineAt(selection.main.head);
		this.fix(line, true);
		if (this.plugin.reviewEnabled(true)) await this.review(line.number, true, true);
	}

	private fix(line: Line, manual: boolean, end?: number) {
		this.apply(line, localEdits(prose(this.view, line), this.ignored(manual), end));
	}

	private apply(line: Line, edits: Edit[]) {
		if (!edits.length) return;
		const changes = edits.map(({ from, to, insert }) => {
			if (this.applied.size >= 100) this.applied.delete(Array.from(this.applied.keys())[0]);
			this.applied.set(line.text.slice(from, to), insert);
			return { from: line.from + from, to: line.from + to, insert };
		});
		this.view.dispatch({ changes, userEvent: "autocorrect", annotations: isolateHistory.of("full") });
	}

	private async review(number: number, manual: boolean, finished: boolean) {
		const { settings, epoch } = this.plugin;
		if (!this.ready() || number > this.view.state.doc.lines || !this.plugin.reviewEnabled(manual) ||
			(!manual && (!settings.automatic_correction || !this.view.hasFocus))) return;
		const file = this.info?.file;
		const { doc, selection } = this.view.state;
		const line = doc.line(number);
		if (line.length > 1000) return;
		const caret = finished ? undefined : selection.main.head - line.from;
		const masked = reviewText(prose(this.view, line), this.ignored(manual), caret);
		if (!masked || this.pending.get(number)?.text === line.text) return;
		this.pending.set(number, line);
		const text = masked.trim();
		const offset = masked.length - masked.trimStart().length;
		const result = await this.plugin.getLLMResponse(text, manual);
		if (this.pending.get(number) !== line) return;
		this.pending.delete(number);
		if (!result || !this.ready() || epoch !== this.plugin.epoch ||
			this.info?.file !== file || number > this.view.state.doc.lines ||
			(!manual && !this.view.hasFocus)) return;
		const latest = this.view.state.doc.line(number);
		if (latest.from !== line.from || latest.text !== line.text ||
			reviewText(prose(this.view, latest), this.ignored(manual), caret) !== masked) return;
		const cursor = this.view.state.selection.main.head - latest.from;
		const edits = remoteEdits(text, result).map(({ from, to, insert }) =>
			({ from: from + offset, to: to + offset, insert }));
		this.apply(latest, edits.filter(e => manual || cursor <= e.from || cursor >= e.to));
	}
}

interface SettingRow {
	name: string;
	desc: string;
	render: (row: Setting) => void;
}

class AutocorrectSettingsTab extends PluginSettingTab {
	constructor(app: App, private autocorrect: AutoCorrecter) {
		super(app, autocorrect);
	}

	getSettingDefinitions(): SettingRow[] {
		const { settings } = this.autocorrect;
		const save = () => this.autocorrect.saveSettings();
		const toggle = (key: "automatic_correction" | "correct_on_enter" | "status_notices") =>
			(row: Setting) => {
				row.addToggle(control => control.setValue(settings[key]).onChange(async value => {
					settings[key] = value;
					await save();
				}));
			};

		const local: SettingRow[] = [
			{
				name: "Automatic correction",
				desc: "Fix common English typos when you type a space or punctuation.",
				render: toggle("automatic_correction"),
			},
			{
				name: "Correct on Enter",
				desc: "Check the last word when you start a new line.",
				render: toggle("correct_on_enter"),
			},
			{
				name: "Personal words",
				desc: "Never change these words. Separate names or terms with commas or new lines.",
				render: row => {
					row.addTextArea(text => text.setPlaceholder("Names, products, shorthand")
						.setValue(settings.ignored_words).onChange(async value => {
							settings.ignored_words = value;
							await save();
						}));
				},
			},
		];
		if (!requireApiVersion("1.11.4")) return local;
		const plugin = this.autocorrect;
		return [
			...local,
			{
				name: "Groq review",
				desc: "Send eligible lines to Groq for harder typos. Automatic review runs after a pause or on Enter. This choice applies to this vault on this device.",
				render: row => {
					row.addDropdown(menu => menu.addOptions({
						off: "Off", manual: "Command only", automatic: "Automatic and command",
					}).setValue(plugin.mode).onChange(value => {
						if (value === "off" || value === "manual" || value === "automatic") {
							plugin.setReview(value, plugin.secretName);
						}
					}));
				},
			},
			{
				name: "Groq API key",
				desc: "Select or create a Groq key in Obsidian’s secret storage. Groq usage limits and charges may apply.",
				render: row => {
					if (!requireApiVersion("1.11.4")) return;
					const secret = new SecretComponent(plugin.app, row.controlEl);
					if (plugin.secretName) secret.setValue(plugin.secretName);
					secret.onChange(name => plugin.setReview(plugin.mode, name ?? ""));
				},
			},
			{
				name: "Review delay",
				desc: "Milliseconds to wait after typing stops before automatic review (minimum 300).",
				render: row => {
					row.addText(text => text.setPlaceholder("1200").setValue(String(settings.correction_delay_ms))
						.onChange(async value => {
							const delay = Number(value);
							if (Number.isSafeInteger(delay) && delay >= 300 && delay <= 2147483647) {
								settings.correction_delay_ms = delay;
								await save();
							}
						}));
				},
			},
			{
				name: "Groq model",
				desc: "Model used for optional spelling review.",
				render: row => {
					row.addText(text => text.setPlaceholder(DEFAULT_SETTINGS.model)
						.setValue(settings.model).onChange(async value => {
							settings.model = value.trim() || DEFAULT_SETTINGS.model;
							await save();
						}));
				},
			},
			{
				name: "Show review status",
				desc: "Show a notice while waiting for Groq.",
				render: toggle("status_notices"),
			},
		];
	}

	// Obsidian versions before 1.13 render the same rows via display().
	display() {
		this.containerEl.empty();
		for (const row of this.getSettingDefinitions()) {
			row.render(new Setting(this.containerEl).setName(row.name).setDesc(row.desc));
		}
	}
}
