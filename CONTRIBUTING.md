# Contributing to Inline Autocorrect

## Report a spelling problem

[Open an issue](https://github.com/WilliamKeating/obsidian-autocorrect/issues/new) with a short, invented sentence that reproduces the problem. Include the exact text you entered, the result you expected, and what appeared instead. Preserve punctuation and Markdown. For example, typing `I recieved [[Maya]]` followed by a space should fix `recieved` and leave the link unchanged.

Mention your Obsidian and plugin versions, platform, editor mode, and how you triggered the correction (space, punctuation, Enter, or the command). If Groq review was on, include its mode and model. Leave out API keys, vault files and private notes.

## Test a change

Use Node.js 22.13 or later in the 22.x series, or Node.js 24. From the repository root, run `npm ci` and then `npm run check`. This runs lint, tests, a production build and release validation. Include the regenerated `main.js` if the bundle changes.

For spelling changes, add a case in `correction.test.ts` that should change and a similar one that should stay untouched. For settings or consent changes, use `settings.test.ts`. Keep offline spelling independent of any account or network connection.

For editor changes, set `OBSIDIAN_PATH` to your Obsidian executable and run `npm run test:e2e` after building. The test creates a temporary vault and simulates Groq replies. It needs no API key.

## Open a pull request

Describe the behavior you changed, include a short example and list the tests you ran. For any new spelling data, include the source and license so others can verify that it can be redistributed.
