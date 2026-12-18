# 🕸️ GraphNote Studio

![hero](assets/hero.svg)

**A free, open-source connected-notes studio — Markdown vault in your browser, [[wikilinks]], backlinks, interactive graph, canvas, bases, tasks, calendar, live preview, split panes, version history, publish, web clipper, bookmarks, command palette, slides, workspaces and 39 built-in plugins. Local-first, offline PWA, MIT.**

> Original implementation, **not affiliated with Obsidian**. It speaks the same open formats (Markdown + YAML frontmatter + wikilinks + `.canvas` + vault ZIP) so your notes move freely between tools. Your vault is yours.

## Try it

Open `index.html` in a browser, or enable GitHub Pages (Settings → Pages → `main` / root) and install it as a PWA. Nothing uploads: the vault lives in your browser storage. **Export a ZIP regularly for backup.**

## Features

- **📝 Notes** — folders, tabs, edit/split/read/**live-preview** modes (edited block raw, rest rendered), **split pane** second note, outline, **editable typed properties** (text/number/date/checkbox/list/link), rename that updates every wikilink.
- **🔗 Connected** — `[[wikilinks]]`, aliases, heading links, embeds `![[Note]]`, backlinks, outgoing links, unresolved-link creation, related-note suggestions.
- **🕸️ Graph** — global + local (depth 1–4), **groups by folder/tag/status with legend + group filter**, orphan toggle, max-nodes cap, drag/pinch-zoom/pan, tap to open. Fast: **10,000-note index + search + operators ≈ 1 s (tested)**.
- **🎨 Canvas** — note/text/**group/link/media** cards, resize, zoom, connect with labelled arrows, import/export Obsidian-compatible `.canvas`.
- **🗄️ Bases** — property **table / cards / gallery** views, group-by, `status = active`, `rating >= 4`, tag filter, sort, CSV export.
- **✅ Tasks & calendar** — every `- [ ]`, due `📅`, priorities, **recurring `🔁 every week`** (completing spawns the next), month calendar, kanban view.
- **📅 Daily notes + templates** — `{{date}}`, `{{time}}`, `{{title}}` variables, Templates/ folder.
- **🔎 Search operators** — `tag:` `path:` `file:` `content:` `prop:status=active` `link:` `task:open` `"phrase"` `/regex/` `-exclude` `OR`, inverted index, Ctrl/Cmd+K.
- **📎 Attachments** — images inline, **PDF page links `![[Book.pdf#page=12]]` + annotation notes**, **audio notes** with player, exported under `Attachments/`.
- **🤖 AI (optional, free)** — local extractive summary + link suggestions with no key/network; or connect a free OpenAI-compatible endpoint (OpenRouter `:free`, Ollama, FreeLLMAPI). Key in memory only, never stored/exported.
- **🕘 Version history** — snapshots, added/removed/changed summary, line diff, restore.
- **🌐 Publish** — export the vault as one standalone HTML site, host anywhere free.
- **✂️ Web clipper** — bookmarklet clips selection/page into `Clippings/` with source frontmatter.
- **🧩 39 built-in plugins** — daily, graph, canvas, bases, tasks, calendar, templates, outline, backlinks, search, history, publish, clipper, word count, random note, pomodoro, kanban, mind map, flashcards (`Q :: A`), sketch cards, audio, PDF, properties, themes, bookmarks, command palette, slash commands, footnotes, note composer, page preview, slides, unique notes, web viewer, workspaces, audio recorder, importer, maps, file recovery, unlinked mentions. Plus safe declarative extensions; arbitrary code refused. API: `window.GraphNote`.
- **🎨 Themes + custom CSS** — dark, light, sepia, forest, ocean, sunset, mono + sanitized custom CSS stored locally. **📱 Mobile** — bottom nav, slide-in notes, touch graph pinch-zoom. **⌨️ Shortcuts** — Ctrl/Cmd+K/N/D/G/E/S.
- **📴 Offline PWA** — service worker app shell, installable.

## Import / export

- **Export** → `graphnote-vault.zip` with plain `.md` files, `Canvas board.canvas`, `Attachments/`. Opens in Obsidian and any Markdown tool.
- **Import** → vault ZIP (stored + deflated), single `.md` files, `.canvas`. `.obsidian/` config folders are skipped safely.
- **GitHub sync** — see [docs/GITHUB_SYNC.md](docs/GITHUB_SYNC.md): keep the exported vault in a private repo for versioned backup, or publish notes with GitHub Pages.

## Honest limits

- Browser storage (localStorage) suits small-to-medium vaults; very large vaults with many attachments should export often and/or use a desktop Markdown app with the same files.
- No native mobile app, no hosted sync service, no community plugin marketplace — by design: free, local, portable.
- Graph layout is a simple force simulation; beyond ~600 visible nodes use group filter / max-nodes cap / local graph. Snapshots live in browser storage too — export ZIPs for real backup.
- AI answers depend on the free endpoint you connect; local mode is extractive, not generative.

## Docs

[Start here](START_HERE.md) · [Features](docs/FEATURES.md) · [Import/export](docs/IMPORT_EXPORT.md) · [GitHub sync](docs/GITHUB_SYNC.md) · [Extensions API](docs/PLUGINS_API.md) · [AI](docs/AI.md) · [Performance](docs/PERFORMANCE.md) · [Comparison](docs/COMPARISON.md)

## Tests

```bash
node tests/core.test.js
```

MIT licence. No personal data, no tracking, no uploads by default.

## v3 — core-plugin parity

Audited against the official Obsidian core-plugin list: every core plugin has a free browser equivalent here (audio recorder, bookmarks, command palette, footnotes, note composer, page preview, properties view, slash commands, slides, unique note, web viewer, workspaces, unlinked mentions, Bases formulas + `.base`, math/Mermaid rendering, importer, maps). Full checklist with honest limits: [docs/PARITY.md](docs/PARITY.md).
