# Site languages: English, Kiswahili, French

Every page has one language picker (English · Kiswahili · Français). The choice is kept in the browser
(`localStorage` key `mzLang`) and used on every page: the home page, the app after sign-in, the investor demo,
and the invite, password reset and owner setup pages. A visitor who has never picked gets Kiswahili or French
if their browser is set to it, and English otherwise. `?lang=sw` or `?lang=fr` in an address also picks it.

## How it works

The pages stay written in English. `prototype/i18n.js` (loaded in each page's `<head>`) loads the chosen
language's word list (`prototype/lang/sw.js` or `prototype/lang/fr.js`) and swaps the English on the page for it,
including everything the app draws later (screens, pop-ups, messages from the server, browser confirm boxes).
Choosing English again puts the English back. Nothing in the app's own code had to be rewritten, so other work on
the pages carries on as before.

- Sentences the app fills in (a name, an amount) are listed with `{1}`, `{2}` where the filled-in parts go, and the
  translation puts them where the language needs them.
- Text inside an element with `translate="no"` or `data-i18n="off"` is never changed. The help chat's log is marked
  this way, because the assistant already answers in the visitor's language.
- English that isn't in the list stays English. Add `?i18n=debug` to an address and the browser console lists the
  text it couldn't translate on that page.
- The maintenance page (worker/maintenance.js) stays English only, as asked.

## Files

| File | What it is |
|---|---|
| `i18n/catalog.mjs` | Lists every piece of English a visitor can see into `i18n/catalog.json` |
| `i18n/sw.json`, `i18n/fr.json` | The translations: `{ "English": "translation" }` |
| `i18n/sw-from-page.json` | Kiswahili the home page already had (its `data-sw` attributes) |
| `i18n/build.mjs` | Builds `prototype/lang/sw.js` and `fr.js` from the JSON files and stamps their version into `i18n.js` |
| `i18n/review.csv` | English, Kiswahili and French side by side for a fluent speaker to check |

## Changing or adding a translation

1. Edit `i18n/sw.json` or `i18n/fr.json` (keep `{1}`, `{2}` in the translation).
2. Run `node i18n/build.mjs` from the repository root, then `node i18n/review.mjs`.
3. Commit the JSON files and the rebuilt `prototype/lang/*.js` and `prototype/i18n.js`.

After adding new English text to a page, run `node i18n/catalog.mjs` (needs `npm i acorn acorn-walk jsdom`
outside the repository) to see what's new, and add its translations.

## Before launch: fluent speaker review

All Kiswahili and French here was written by Claude, not machine-translated word by word, but it has not yet been
checked by a fluent speaker. **Wording about money, terms, tax, insurance, escrow, disputes and the law must be
checked before it goes live**: `review.csv` marks those rows "yes" in the first column (about 600 rows) and lists
them first. The Terms and privacy notice themselves aren't on the site yet; when they are, they need a proper
legal translation, not this list.
