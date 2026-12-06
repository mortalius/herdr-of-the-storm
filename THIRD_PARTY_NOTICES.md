# Third-party notices

Parts of Herdr of the Storm come from other people's open-source work. Their licences apply to those parts and
their notices are kept here, as the licences require.

| Part | Based on | Licence | Copyright |
| --- | --- | --- | --- |
| `mods/hots-chrome/`, `hots-pane/`, `hots-tabs/`, `hots-files/`, `hots-confirm/`, `hots-menu/`, `hots-status/` | the mods shipped with Herdr App 0.1.18 (`workspace-chrome`, `pane`, `tabs`, `files`, `confirm`, `menu`, `workspace-status`), modified | Apache-2.0 | Herdr |
| `mods/hots-status/context/`, `limits/`, `context-io.js`, `integrations/` | the context reader, its Codex, pi and opencode strategies, the plan limits store and the agent integrations of `roundup-pane` from [carstenlucke/herdr-roundup](https://github.com/carstenlucke/herdr-roundup) at `98ec16a`, modified (no Claude Code part, its own folders, exec instead of file reads for WSL mode) | Apache-2.0 | carstenlucke |
| `mods/hots-reopen/` | `reopen-tab`, shipped with Herdr App 0.1.20, modified (exact Claude Code sessions, the card's looks, pin tabs, a menu; its agent adapter left out) | Apache-2.0 | Herdr |
| `mods/hots-sidebar/` | `better-sidebar` 3.10.0 from [munza/herdr-mods](https://github.com/munza/herdr-mods) at `35425e6`, modified (hero cards, the space menu, agent names) | Apache-2.0 | munza |
| `mods/hots-preview/`, and its copies `mods/hots-files/open-file.js` and `paths.js` | `file-preview` (`cria-file-preview`) from [gsydler/herdr-cria](https://github.com/gsydler/herdr-cria) at `82ce1eb`, modified | Apache-2.0 | gsydler |
| `mods/hots-files/main.js`, `disk.js`, `git.js`, `actions.js`, `icon.js` | `filetree` and `file-icons` from [cybertron288/herdr-mods](https://github.com/cybertron288/herdr-mods) at `34e7c33` | MIT | (c) 2026 cybertron288 |
| the same parts of `mods/hots-files/`, through `filetree` | claude-code-filetree, which `filetree` ports | MIT | (c) 2026 Kurt Buhler |
| `mods/hots-files/icons/`, `mods/hots-files/icons.js` | [Symbols](https://github.com/miguelsolorio/vscode-symbols) 0.0.26 | MIT (`mods/hots-files/icons/LICENSE`) | (c) 2020-22 Miguel Solorio |
| `mods/hots-files/fonts/Geist-Italic.ttf` | [Geist](https://github.com/vercel/geist-font) 1.8.2, unchanged | SIL Open Font License 1.1 (`mods/hots-files/fonts/OFL.txt`) | (c) 2024 The Geist Project Authors |
| `mods/hots-pane/sparkles.svg`, `mods/hots-pane/dices.svg`, `mods/hots-pane/sticky-note.svg` | [Lucide](https://lucide.dev) `sparkles`, `dices`, `sticky-note` | ISC | (c) Lucide Contributors 2022, portions (c) Cole Bemis 2013-2022 (Feather, MIT) |
| `mods/hots-files/link.svg` | [Lucide](https://lucide.dev) `arrow-up-right` | ISC | (c) Lucide Contributors 2022, portions (c) Cole Bemis 2013-2022 (Feather, MIT) |
| `mods/hots-sidebar/heroes/*.png` | the hero portraits of [heroesofthestorm.fandom.com/wiki/Hero](https://heroesofthestorm.fandom.com/wiki/Hero) | — | — |

## MIT licence text (Symbols, cybertron288/herdr-mods, claude-code-filetree)

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN
AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## ISC licence text (Lucide)

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.

## Apache-2.0

Licensed under the Apache License, Version 2.0, the licence of this repository (see `LICENSE`). Every mod listed
above under Apache-2.0 is a modified copy, renamed throughout (folders, asset paths, overlays, shared keys and
commands).
