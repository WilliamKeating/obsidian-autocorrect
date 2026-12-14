# Inline Autocorrect

Type `Teh sentnce` followed by a space and you get `The sentence`. Common English spelling fixes work offline with no setup. The plugin checks the word you just finished and leaves ambiguous guesses alone.

- Type a space or punctuation to finish a word. **Correct on Enter** also checks the last word when you start a new line.
- Use **Autocorrect current line** in the command palette to check a whole line, including pasted prose. This works with **Automatic correction** off.
- Press **Undo** immediately after a correction to restore your spelling. Automatic checks then skip that spelling in this editor session. For a permanent exception, add it to **Personal words** in settings.
- If you prefer to do every check yourself, turn off **Automatic correction** and assign a hotkey to the command.

The plugin changes individual words. It uses the editor's Markdown parser to skip code blocks, frontmatter, headings, comments and math. It also masks links, tags, URLs and email addresses, so prose around them can still be corrected. Unusual syntax and unfamiliar names can fool it. Check changes with Undo if needed.

## Optional Groq review

Leave the API key blank to keep all spelling checks on your device. Optional review requires a [Groq account and API key](https://console.groq.com/keys). Groq usage limits and charges may apply. With a key, the plugin can send the text of the current line to Groq after a pause, on Enter or when you run the command. **Copying settings that contain a key enables review.** The key is saved in the plugin's data.json in the vault. Clear it to stop sending text.

Only lines up to 1,000 characters containing an unfamiliar lowercase English word are eligible. The plugin masks recognized protected spans and personal words before sending. Other prose on the line can contain sensitive information. Masking is best effort. Use offline mode for private notes.

The default model is `openai/gpt-oss-120b`. The plugin rejects responses that change word count, punctuation or whitespace, and discards late responses if the line changed. Network failures leave local spelling active.

## Manual installation

1. Download `main.js` and `manifest.json` from the same [GitHub release](https://github.com/WilliamKeating/obsidian-autocorrect/releases) starting with 2.2.0, or build them from source.
2. Close Obsidian. Put both files in `.obsidian/plugins/inline-autocorrect/` in your vault.
3. Open the vault and enable **Inline Autocorrect** under **Settings → Community plugins**.

### Upgrading from Obsidian Autocorrect

The plugin ID changed in 2.2.0. Disable the old plugin first to prevent duplicate corrections. To keep your settings, close Obsidian and copy just `data.json` from the old `obsidian-autocorrect` folder to the new `inline-autocorrect` folder before enabling it. This includes any saved Groq key. Skip the copy for a fresh offline setup. Reassign any hotkey for the current line command.

## Development

Use Node.js 22.13 or newer on the 22.x line, or Node.js 24. Run `npm ci` and `npm run check` to lint, test, build and verify the release files. Set `OBSIDIAN_PATH` to the Obsidian executable and run `npm run test:e2e` for a desktop test with a temporary vault and simulated Groq replies.

## Data and license

The code is [MIT licensed](LICENSE). The bundled English frequency list comes from Carrot's adaptation of wordfreq 3.1.1 and is licensed under CC BY-SA 4.0. See [the spelling data notice](spelling/NOTICE.txt) for credits. The build embeds that notice in main.js.
