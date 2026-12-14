import { describe, expect, it } from "vitest";
import {
	parseCorrectionResponse,
	localEdits, maskLine, remoteEdits, reviewText,
	shouldCorrectLine,
	splitEditableLine,
	validateCorrection,
} from "./correction";

describe("splitEditableLine", () => {
	it("preserves list and task prefixes outside the LLM input", () => {
		expect(splitEditableLine("\t- [ ] teh thing")).toEqual({
			prefix: "\t- [ ] ",
			body: "teh thing",
		});
	});

	it("preserves blockquote prefixes outside the LLM input", () => {
		expect(splitEditableLine("> teh thing")).toEqual({
			prefix: "> ",
			body: "teh thing",
		});
	});
});

describe("shouldCorrectLine", () => {
	it("corrects prose-like lines", () => {
		expect(shouldCorrectLine("This sentnce has a typo").shouldCorrect).toBe(true);
	});

	it("skips empty and punctuation-only lines", () => {
		expect(shouldCorrectLine("   ").shouldCorrect).toBe(false);
		expect(shouldCorrectLine("... 123 !!!").shouldCorrect).toBe(false);
	});

	it("skips markdown structures that are easy to corrupt", () => {
		expect(shouldCorrectLine("# Headng").shouldCorrect).toBe(false);
		expect(shouldCorrectLine("#tag").shouldCorrect).toBe(false);
		expect(shouldCorrectLine("| --- | --- |").shouldCorrect).toBe(false);
	});

	it("skips URLs and email addresses", () => {
		expect(shouldCorrectLine("https://example.com/thng").shouldCorrect).toBe(false);
		expect(shouldCorrectLine("person@example.com").shouldCorrect).toBe(false);
	});
});

describe("parseCorrectionResponse", () => {
	it("parses compact JSON responses", () => {
		expect(parseCorrectionResponse('{"corrected":"the thing"}')).toBe("the thing");
	});

	it("falls back to legacy corrected_text tags", () => {
		expect(parseCorrectionResponse("<corrected_text>the thing</corrected_text>")).toBe(
			"the thing"
		);
	});
});

describe("validateCorrection", () => {
	it("accepts straightforward spelling corrections", () => {
		expect(validateCorrection("teh thing", "the thing")).toEqual({
			accepted: true,
			corrected: "the thing",
		});
	});

	it("rejects markdown structure that was not present in the original", () => {
		expect(validateCorrection("important thing", "#important thing").accepted).toBe(
			false
		);
		expect(validateCorrection("important thing", "[[important thing]]").accepted).toBe(
			false
		);
	});

	it("rejects noisy rewrites", () => {
		expect(validateCorrection("teh thing", "the thing\n\nextra").accepted).toBe(
			false
		);
		expect(validateCorrection("short", "a very long rewrite that is not autocorrect").accepted).toBe(
			false
		);
	});
});

function corrected(line: string, ignored: string[] = []): string {
	const edits = localEdits(maskLine(line), new Set(ignored));
	return edits.reverse().reduce((text, edit) =>
		text.slice(0, edit.from) + edit.insert + text.slice(edit.to), line);
}

describe("offline spelling", () => {
	it.each([
		["Teh freind recieved it.", "The friend received it."],
		["A keybaord and a documment", "A keyboard and a document"],
		["An imporant corretion", "An important correction"],
		["That was definately wierd!", "That was definitely weird!"],
		["🙂   teh   sentnce  ", "🙂   the   sentence  "],
		["> 1. **teh** _freind_", "> 1. **the** _friend_"],
		["- [x] teh meeting", "- [x] the meeting"],
	])("fixes %s", (source, target) => {
		expect(corrected(source)).toBe(target);
		expect(corrected(target)).toBe(target);
	});

	it.each([
		"their there they're were form from casual causally",
		"simle plaed", // ambiguous between multiple plausible restorations
		"TEH tEh UChicago raycast Carrot Scaffoly macOS",
		"caret annul arcing advisee underling",
		"teh_id teh123 abc-teh résumé caféteh teh’s 中文teh",
		"[[teh page|teh]] ![[teh.png]] #teh @teh ^teh",
		"person@teh.example https://teh.site/a teh.md /teh/dir",
		"~~~teh", "# teh heading", "> [!note] teh title",
	])("preserves %s", line => expect(corrected(line)).toBe(line));

	it("handles protected spans without shifting the rest of the line", () => {
		const line = "🙂 [[teh link]] [teh](url) `teh` #teh $teh$ %% teh %% teh";
		expect(corrected(line)).toBe(line.slice(0, -3) + "the");
	});

	it("honors personal words case insensitively", () => {
		expect(corrected("Teh freind", ["teh"])).toBe("Teh friend");
	});

	it("limits automatic edits to the completed word", () => {
		expect(localEdits("teh sentnce freind", new Set(), 11))
			.toEqual([{ from: 4, to: 11, insert: "sentence" }]);
	});
});

describe("optional review", () => {
	it("skips familiar prose, the current word, ignored words and long lines", () => {
		expect(reviewText("Everything looks good.", new Set())).toBeNull();
		expect(reviewText("An alternitive", new Set(), 14)).toBeNull();
		expect(reviewText("An alternitive", new Set(["alternitive"]))).toBeNull();
		expect(reviewText("alternitive ".repeat(100), new Set())).toBeNull();
	});

	it("redacts ignored and protected text before review", () => {
		const input = "An alternitive [[Secret]] `private` wiht mydraft";
		const text = reviewText(maskLine(input), new Set(["wiht"]), input.length);
		expect(text?.trim()).toBe("An alternitive");
		expect(text?.length).toBe(input.length);
	});

	it("accepts nearby spelling repairs as word edits only", () => {
		expect(remoteEdits("An alternitive!", "An alternative!"))
			.toEqual([{ from: 3, to: 14, insert: "alternative" }]);
	});

	it.each([
		["important thing", "interesting thing"],
		["form", "from"],
		["teh quick fox", "the fast fox"],
		["An alternitive", "An alternative."],
		["An  alternitive", "An alternative"],
		["An alternitive", "an alternative"],
		["teh 13", "the 14"],
		["teh", "the\r"],
		["I do not agree", "I do now agree"],
		["nverr", "never"],
		["caret", "carpet"],
		["freind", "Friend"],
		["[[teh]]", "[[the page]]"],
	])("rejects unsafe changes to %s", (before, after) => {
		expect(remoteEdits(before, after)).toEqual([]);
	});

	it.each(['{"corrected":42}', 'Answer: {"corrected":"the"}', 'the', '{"corrected":"the"'])(
		"rejects unstructured or truncated responses", value => {
			expect(parseCorrectionResponse(value)).toBeNull();
		});
});
