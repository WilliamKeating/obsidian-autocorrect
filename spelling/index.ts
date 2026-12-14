import { exceptions } from "./exceptions";
import data from "./English.tsv?raw";

// Zipf frequencies in hundredths. The list includes some very common typos.
const frequency = new Map<string, number>();
for (const row of data.trim().split("\n")) {
	const [word, score] = row.split("\t");
	frequency.set(word, Number(score));
}

const common = new Map(Object.entries({
	teh: "the", hte: "the", adn: "and", taht: "that", thta: "that",
	tihs: "this", thsi: "this", wiht: "with", waht: "what", whcih: "which",
	wich: "which", hwat: "what", thier: "their", wierd: "weird", freind: "friend",
	recieve: "receive", recieved: "received", recieving: "receiving",
	becuase: "because", beacuse: "because", becasue: "because", becouse: "because",
	definately: "definitely", definitly: "definitely", definetely: "definitely",
	seperate: "separate", seperately: "separately", occured: "occurred",
	occuring: "occurring", untill: "until", foudn: "found", abotu: "about",
	woudl: "would", shoudl: "should", coudl: "could", ahve: "have",
	actully: "actually", acutally: "actually", mesage: "message", sentnce: "sentence",
	sentance: "sentence", tommorow: "tomorrow", tommorrow: "tomorrow",
	neccessary: "necessary", necesary: "necessary", neccesary: "necessary",
	diffrent: "different", acheive: "achieve",
	writting: "writing", restaraunt: "restaurant", enviroment: "environment",
	autocorect: "autocorrect", misspeling: "misspelling", mispell: "misspell",
	maintenence: "maintenance", neccessarily: "necessarily",
	definitelly: "definitely", langauge: "language", goverment: "government",
	independant: "independent", beleive: "believe", buisness: "business",
	existance: "existence", successfull: "successful", usefull: "useful",
	sucessful: "successful", tomorow: "tomorrow",
	knowlege: "knowledge", embarass: "embarrass", accomodate: "accommodate",
}));

export function known(word: string): boolean {
	return frequency.has(word);
}

// Try one mechanical error at a time. Keep real words, ambiguous guesses,
// short names and unfamiliar capitalized terms unchanged.
export function localSpelling(word: string): string | undefined {
	if (!/^[A-Za-z][a-z]{2,19}$/.test(word)) return;
	const lower = word.toLowerCase();
	const fix = common.get(lower);
	if (fix) return lower === word ? fix : fix[0].toUpperCase() + fix.slice(1);
	if (known(word) || exceptions.has(word) || word.length < 5 || word !== lower) return;

	const candidates = new Set<string>();
	for (let i = 1; i < word.length; i++) {
		const left = word.slice(0, i - 1);
		const right = word.slice(i + 1);
		const a = word[i - 1], b = word[i];
		const swapOrBounce = left + b + (a === b ? "" : a) + right;
		if ((frequency.get(swapOrBounce) ?? 0) >= 340) candidates.add(swapOrBounce);

		if (i === 1) continue;
		for (const letter of "abcdefghijklmnopqrstuvwxyz") {
			const restored = left + a + letter + b + right;
			if ((frequency.get(restored) ?? 0) >= 395) candidates.add(restored);
		}
	}
	if (candidates.size === 1) return candidates.values().next().value;
}
