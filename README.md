# ArmyChess AI

Luzhanqi — Chinese army chess · 军棋 — on a 5×12 board, in the browser. Play Jade or
Red against a built-in engine, or connect any OpenAI-compatible model and let it play.

No build step, no framework, no backend. Serve the folder as static files and it runs.

---

## Features

**The game.** Full Luzhanqi rules: 25 hidden pieces a side, ranks 9 down to 1, bombs and
landmines, the immobile flag, roads and railways, camps and headquarters. Deployment is a
drag-and-drop puzzle in its own right — the flag must sit in a headquarters, mines in the
last two rows, bombs off the back row, and camps stay empty.

**Two opponents.**

- *Built-in engine* — scores moves with piece values, hidden-rank beliefs and a simple
  position term. It needs no account, key or network.
- *Your own model* — point it at any OpenAI-compatible `chat/completions` endpoint and
  provide a model id. The key is stored in `localStorage` and sent only to the endpoint you
  enter.

**A model cannot cheat.** Every reply is parsed into a from-to pair, matched against the
legal list for the current position, and re-matched immediately before it is played. An
illegal or unreachable model falls back to the built-in engine.

**Built for playing.** A JungleChess-style start card over the board lets you pick Jade or
Red before deployment. From there: tap-to-select legal moves, a battle log with the same
piece icons as the board, a deployment shuffle, a result sheet that explains how the battle
ended, and a rank key shared by the rules sheet and the sidebar. The old hint strip under
the board was removed; turn state lives in the side panel instead.

**Language agnostic board.** Every piece is a coloured SVG insignia embedded as a data URI:
crown and crossed weapons, stars, eagle, oak leaf, bars, a sapper with a shovel, bomb,
landmine and flag. No Chinese glyph appears on a tile; the board stays readable in every
shipped language.

---

## Languages

Twelve, each as its own HTML file with its own `hreflang`, `og:locale` and JSON-LD
`inLanguage`, plus a selector in the header:

`en` English · `zh` 中文 · `hi` हिन्दी · `es` Español · `fr` Français · `id` Bahasa Indonesia ·
`pt` Português · `ru` Русский · `ar` العربية · `ja` 日本語 · `ko` 한국어 · `vi` Tiếng Việt

Arabic ships as `ar.html` with `dir="rtl"`. The surrounding chrome mirrors; the board does
not — a 5×12 grid with lettered files has to keep its orientation.

Each page is a standalone static file. Its `<head>` copy is written into the file, while
visible strings come from `i18n.js` at runtime. To add a language, add an entry to `LANGS`
and `META` and a dictionary to `STR` in `i18n.js`, then copy an existing page and update
its `<html lang>`, `dir` and head metadata.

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

## Structure

```
armychess-ai/
├── index.html            English page
├── zh.html … vn.html     the other eleven languages
├── app.js                rules, engine, piece art, AI turn, rendering, wiring (ES module)
├── i18n.js               LANGS, META and the twelve string dictionaries
├── style.css             all styling, including RTL overrides
├── icon.svg              manifest icon
├── manifest.webmanifest  install metadata
├── sw.js                 offline app-shell cache
└── og-image.png          social preview
```

There is no build step and no tooling directory — deploy the folder as-is. All twelve pages
share one stylesheet and the same two ES modules; a logic or translation change is a
single-file edit that takes effect on every language.

`app.js` is organised in the order a move takes through the program: board geometry and
rules, piece art, configuration, state, rendering, play, AI, then page chrome and wiring.
Key functions carry JSDoc type annotations, and the board topology, hidden-rank beliefs and
AI validation steps have inline explanations where the logic is not self-evident.

---

## Credits

Piece insignia are original inline SVGs. The visual language follows conventional military
rank badges — laurel, stars, crown, eagle, oak leaf and bar — so the tiles read without
translated text.
