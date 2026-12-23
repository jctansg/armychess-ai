# ArmyChess AI

Luzhanqi — Chinese army chess · 军棋 — on a 5×12 board, in the browser. Play Jade or
Red against a built-in engine, or connect any OpenAI-compatible model and let it play.

**Live:** https://jctansg.github.io/armychess-ai/

No build step, no framework, no backend. Open `index.html` from a static server and it runs.

---

## Features

**The game.** Full Luzhanqi rules: 25 hidden pieces a side, ranks 9 down to 1, bombs and
landmines, the immobile flag, roads and railways, camps and headquarters. Deployment is a
drag-and-drop puzzle in its own right — the flag must sit in a headquarters, mines in the
last two rows, bombs off the back row, and camps stay empty.

**Two opponents.**

- *Built-in engine* — scores moves with piece values, hidden-rank beliefs and a simple
  position term. It needs no account, no key and no network, and it is what you get out of
  the box.
- *Your own model* — point it at any OpenAI-compatible `chat/completions` endpoint (OpenAI,
  OpenRouter, Groq, LM Studio, Ollama, vLLM…) and give it a model id. The key is stored in
  your browser's `localStorage` and sent only to the endpoint you enter.

**A model cannot cheat.** Every reply is parsed into a from-to pair, matched against the legal
move list for the current position, and re-matched immediately before it is played. An
illegal or unreachable model falls back to the built-in engine, so a wrong, slow or
unreachable model costs you a turn of engine play, never a corrupt board.

**Built for playing.** A JungleChess-style start card over the board lets you pick Jade or
Red before deployment. From there: tap-to-select legal moves, a battle log with the same
piece icons as the board, a deployment shuffle, a result sheet that explains how the battle
ended, and a rank key shared by the rules sheet and the sidebar. The old hint strip under
the board was removed; turn state lives in the side panel instead.

**Language agnostic board.** Every piece is a coloured SVG insignia embedded as a data URI:
crown and crossed weapons, stars, eagle, oak leaf, bars, a sapper with a shovel, bomb,
landmine and flag. No Chinese glyph appears on a tile; the board stays readable in every
shipped language.

**Private.** The page has no backend, no analytics and no accounts. Nothing leaves the browser
except a request you configure yourself and the contact form you choose to send.

---

## Requirements
- Node.js `>=22.23.4`
- npm

## Commands
Run these from the project root:

```sh
npm install
npm run dev       # local dev server at localhost:4321/armychess-ai/
npm run build     # production build into dist/
npm run preview   # preview dist/ locally
npm run astro ... # run Astro CLI commands
```

The deployable site is the `dist/` directory. It is deployed at `https://jctansg.github.io/armychess-ai/`, so `astro.config.mjs` sets `site` and `base`.

## Languages
Twelve, each with its own route, `hreflang`, `og:locale` and JSON-LD `inLanguage`, plus a selector in the header. English lives at `/`; the other eleven languages get their own routes (`/zh/`, `/hi/`, `/es/`, `/fr/`, `/id/`, `/pt/`, `/ru/`, `/ar/`, `/ja/`, `/ko/`, `/vi/`). `vn` is the internal code; it maps to the ISO `vi` prefix.

Arabic renders as `dir="rtl"`. The surrounding chrome mirrors; the board does not — a 5×12 grid with lettered files has to keep its orientation to stay readable.

Page copy is translated at build time from the dictionaries in `src/lib/i18n.js`; runtime strings go through `t()`. To add a language, add an entry to `LANGS` in `src/lib/locales.js`, a dictionary to `STR` and head copy to `META` in `src/lib/i18n.js`, and a menu item in `src/pageComponents/ArmyChess.astro`.

---

## Play

Pick **Jade** to move first or **Red** to move second on the start card over the board.
Drag pieces around the deployment zone to set up — the flag must sit in a headquarters,
mines in the last two rows, bombs off the back row, and camps stay empty — then press
**Start battle**. Tap one of your pieces to see its legal moves, then tap a highlighted
square to move or attack. **Shuffle** rearranges your setup before the battle; **New game**
returns to the start card.

| Action | Where |
| --- | --- |
| How to play, and the rank legend | `?` in the header |
| Connect an AI model | **Connect your AI**, or **AI settings** in the Opponent card |
| Change language | The selector in the header |
| End the battle early | **New game** in the side panel |

---

## Run locally

ES modules will not load over `file://`, so serve the directory:

```bash
python3 -m http.server 8000
# then open http://localhost:8000/armychess-ai/
```

The contact endpoint only accepts requests from the GitHub Pages origin, so contact
delivery works on the deployed site; local previews show the endpoint error by design.

---

## Project structure
```text
src/
├── pageComponents/   Page body (ArmyChess.astro)
├── layouts/          Base HTML document and head metadata
├── lib/              i18n dictionaries + META copy, locale helpers, SEO, sitemap
├── pages/            Routes (/ and /[locale]/), 404 and sitemap.xml endpoint
├── scripts/          Rules, engine, piece art, AI turn, rendering, wiring (app.js)
├── styles/           Global CSS, including the RTL overrides
├── content.js        Site identity and canonical URL
public/
├── icon.svg
├── og-image.png
├── manifest.webmanifest
└── sw.js             Service worker (PWA offline cache)
```

All twelve routes share one page component, one stylesheet and the same two ES modules;
changing game logic or a translation is a single-file edit that takes effect on every
language.

`app.js` is organised in the order a move takes through the program: board geometry and
rules, piece art, configuration, state, rendering, play, AI, then page chrome and wiring.
Key functions carry JSDoc type annotations, and the board topology, hidden-rank beliefs and
AI validation steps have inline explanations where the logic is not self-evident.

---

## Updating content
- Site identity and canonical URL: `SITE` in `src/content.js`
- Languages and URL prefixes: `src/lib/locales.js`
- Translations: `STR` in `src/lib/i18n.js`; head copy: `META` in the same file
- Page copy and markup: `src/pageComponents/ArmyChess.astro`
- Game logic, engine and prompts: `src/scripts/app.js`

## Deployment
1. Run `npm run build`.
2. Upload the contents of `dist/` to the static host.
3. Confirm `SITE.url` in `src/content.js` and `base` in `astro.config.mjs` match the final public URL.

---

## Credits

Piece insignia are original inline SVGs. The visual language follows conventional military
rank badges — laurel, stars, crown, eagle, oak leaf and bar — so the tiles read without
translated text.

## License

MIT
