# Inline Autocorrect

Type `I recieved teh notes from [[Maya]]` and you get `I received the notes from [[Maya]]`. Inline Autocorrect fixes common English spelling mistakes as you finish each word. It works offline without an account or an API key.

[See a before-and-after example in Obsidian](docs/inline-autocorrect.png)

- **Keep typing.** A space or punctuation finishes a word. **Correct on Enter** also checks the last word when you start a new line.
- **Undo a fix.** Your original spelling comes back and automatic checks skip it for the rest of the editor session.
- **Keep your vocabulary.** Add names and technical terms to **Personal words**, separated by commas or new lines.
- **Check pasted text.** Run **Autocorrect current line** from the command palette. You can assign a hotkey and turn off **Automatic correction** if you prefer manual checks.

The plugin changes individual words and leaves ambiguous guesses alone. It uses the editor's Markdown parser to skip code blocks, frontmatter, headings, comments and math. It also masks links, tags, URLs and email addresses so the prose around them can still be corrected. Unusual syntax and unfamiliar names can fool it.

## Optional Groq review

**Groq review is off by default.** Local correction is free. On Obsidian 1.11.4 or later, you can use Groq to check harder spelling mistakes. This requires a [Groq account and API key](https://console.groq.com/keys). Groq limits and charges may apply.

1. In **Settings → Inline Autocorrect**, select or create a Groq API key using Obsidian’s secret storage.
2. Set **Groq review** to **Command only** to send eligible text when you run the command, or **Automatic and command** to include automatic checks after a pause or on Enter. Automatic checks also require **Automatic correction** to be on.
3. Select **Off** to stop sending text. The review mode and secret name are specific to this vault on this device. The plugin does not save your key in its settings file.

The plugin sends at most one line per request directly to Groq. Only lines up to 1,000 characters containing an unfamiliar lowercase word qualify. Recognized protected spans and personal words are masked first. Other text on the line can contain sensitive information. Masking is best effort. Leave review off for private notes. See [Groq’s data handling policy](https://console.groq.com/docs/your-data).

The default model is `openai/gpt-oss-120b`. The plugin rejects changes to word count, punctuation and whitespace. It discards late responses if the line changed. Network failures leave local spelling active.

## Installation

Version 2.2.1 and later require Obsidian 1.11.4 or newer. Find [Inline Autocorrect in the community directory](https://community.obsidian.md/plugins/inline-autocorrect) or install the files manually.

### Manual installation

1. Download `main.js` and `manifest.json` from the same [GitHub release](https://github.com/WilliamKeating/obsidian-autocorrect/releases) starting with 2.2.0, or build them from source.
2. Close Obsidian. Put both files in `.obsidian/plugins/inline-autocorrect/` in your vault.
3. Open the vault and enable **Inline Autocorrect** under **Settings → Community plugins**.

### Upgrading from Obsidian Autocorrect

The plugin ID changed in 2.2.0. Disable the old plugin first to prevent duplicate corrections. Install the new version in its own folder and reassign any hotkey. Enter personal words again in settings. Keep the old settings file private because it may contain a plaintext key. Inline Autocorrect ignores legacy keys. If you use Groq, set it up again using the instructions above.

## Development

See [Contributing](CONTRIBUTING.md) for bug reports, test cases and pull requests.

Use Node.js 22.13 or newer on the 22.x line, or Node.js 24. Run `npm ci` and `npm run check` to lint, test, build and verify the release files. Set `OBSIDIAN_PATH` to the Obsidian executable and run `npm run test:e2e` for a desktop test with a temporary vault and simulated Groq replies.

## Data and license

The code is [MIT licensed](LICENSE). The bundled English frequency list comes from Carrot's adaptation of wordfreq 3.1.1 and is licensed under CC BY-SA 4.0. See [the spelling data notice](spelling/NOTICE.txt) for credits. The build embeds that notice in main.js.
