# Features

## Notes & editor
Folders, tabs, edit/split/read, live preview, outline, properties, rename with wikilink propagation, delete with confirmation, word count.

## Links
`[[Note]]`, `[[Note|alias]]`, `[[Note#Heading]]`, `![[Embed]]`, backlinks, outgoing, unresolved (click to create), related suggestions (shared tags/links/words).

## Graph
Global + local (depth 1–4), force layout, tag/text filter, orphan toggle, drag nodes, zoom, pan, click to open. Node size = degree.

## Canvas
Note/text cards, drag, connect mode with arrows, double-click open/edit, right-click delete, `.canvas` import/export (Obsidian Canvas shape).

## Bases
Frontmatter property tables. Query syntax: `field = value`, `!=`, `>`, `<`, `>=`, `<=`, `contains`. Tag filter, sort, CSV export. Built-in columns: title, folder, tags, words, links, backlinks.

## Tasks & calendar
Vault-wide `- [ ]` extraction, `📅 YYYY-MM-DD` due dates, 🔺/🔽 priorities, month calendar with due counts and daily-note dots, toggle writes back to the note.

## Daily notes & templates
`Daily/YYYY-MM-DD.md` from `Templates/Daily template.md`. Variables: `{{date}}`, `{{time}}`, `{{title}}`.

## Search
Inverted index, prefix matching, title/tag/body ranking, snippets, `#tag` queries, quick switcher (Ctrl/Cmd+K) with create-on-Enter.

## Attachments
Images embedded inline; PDF attached with preview; both exported under `Attachments/`.

## Themes & shortcuts
Dark/light/sepia/forest. Ctrl/Cmd+K open, +N new, +D daily, +G graph, +E mode, +S save, Esc close.

## PWA / offline
Service worker caches the app shell; installable; vault in localStorage.


## v2 — power parity

- **Live preview**: edited block shows raw Markdown, other blocks render; click a block to jump the cursor there.
- **Split pane**: second note beside the editor, picker in the note header.
- **Properties**: typed (text/number/date/datetime/checkbox/list/url/link), editable inline, add-property row, schema inferred across the vault.
- **Graph**: group by folder/tag/status, legend chips, group filter, max-nodes cap, pinch zoom on touch.
- **Canvas**: group/link/media cards, card resize, board zoom, labelled edges, `.canvas` round-trip.
- **Bases**: table/cards/gallery views, group-by any property, cover image from first image or `cover:`.
- **Search operators**: `tag: path: file: content: prop:key=value link: task:open "phrase" /regex/ -exclude OR`.
- **Recurring tasks**: `- [ ] Gym 🔁 every week 📅 2026-12-20` — completing creates the next occurrence.
- **PDF/audio**: `![[Book.pdf#page=12]]` page links, annotation note template, audio attach + player.
- **History**: snapshots (max 30), diff summary + line diff, restore.
- **Publish**: standalone HTML export of the vault with navigation.
- **Web clipper**: bookmarklet → `Clippings/` note with source; paste-clip JSON fallback.
- **Built-in plugins (24)**: see README. Flashcards use `Question :: Answer`; kanban groups tasks todo/scheduled/done; pomodoro timer.
- **Themes/CSS/mobile**: 7 themes, sanitized custom CSS, bottom mobile nav, slide-in sidebar.

## v3 — same options, free

- **Editor**: math `$…$`/`$$…$$` (local TeX subset), Mermaid flowcharts → SVG, syntax-highlighted code, footnotes + view, block refs `^id`, comments `%%…%%`, foldable callouts, nested lists, find & replace (Ctrl/Cmd+H, regex).
- **Core plugins**: bookmarks (notes+searches), command palette (Ctrl/Cmd+P, 30 commands), slash commands (`/`), note composer (merge/split), page preview hover, properties view (mixed-type warnings), slides, unique note creator, web viewer + clip, workspaces, audio recorder, tags view + rename tag, unlinked mentions, core-plugin toggles in Settings.
- **Bases**: formulas (`score = rating * 2`, `if()`, `concat()`, `daysbetween()`…), summaries (sum/avg/min/max), `.base` import/export.
- **File recovery**: auto-snapshots every N minutes when changed + manual snapshots/diff/restore.
- **Importer**: ZIP, Markdown, HTML→Markdown, CSV→table, JSON, `.canvas`, `.base`. **Maps**: offline lat/lng scatter.
- Full audited checklist: [PARITY.md](PARITY.md).
