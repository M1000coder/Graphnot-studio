# Core-plugin parity checklist (v3)

Audited against the official Obsidian core-plugin list
(https://obsidian.md/help/plugins, checked 2026-12-18). GraphNote Studio is
an original MIT implementation — no Obsidian code, branding or assets; only
open formats (Markdown, wikilinks, `.canvas`, `.base`-style views) so vaults
move freely. "Same options" below means the same user-facing capability in
the browser, not a pixel-identical UI.

| Obsidian core plugin | GraphNote v3 | Notes |
|---|---|---|
| Audio recorder | ✅ 🎙 Record button | MediaRecorder, attaches `![[recording.webm]]`; needs mic permission |
| Backlinks | ✅ + unlinked mentions | Right sidebar, both lists |
| Bases | ✅ + formulas/summaries/.base | Safe formula evaluator, table/cards/gallery, group-by, CSV |
| Bookmarks | ✅ | Notes + searches, sidebar, Ctrl/Cmd+Shift+B |
| Canvas | ✅ | Note/text/group/link/media cards, labelled edges, `.canvas` round-trip |
| Command palette | ✅ Ctrl/Cmd+P | 30 commands |
| Daily notes | ✅ | Template, calendar dots, click-a-day |
| File explorer | ✅ | Folders, tabs, rename with link propagation |
| File recovery | ✅ | Auto-snapshots (configurable minutes) + manual, diff, restore |
| Footnotes view | ✅ | Sidebar list + rendered footnote section |
| Graph view | ✅ | Global/local, groups, filters, orphans, max nodes, pinch zoom |
| Note composer | ✅ | Merge into another note, split at heading |
| Outgoing links | ✅ | Right sidebar |
| Outline | ✅ | Right sidebar headings |
| Page preview | ✅ | Hover a wikilink for a summary card |
| Properties view | ✅ | Vault-wide schema, mixed-type warnings, typed inline editing |
| Publish | ✅ free export | Standalone HTML download; no hosted service (host anywhere free) |
| Quick switcher | ✅ Ctrl/Cmd+K | Open or create |
| Random note | ✅ | Settings / command palette |
| Search | ✅ operators | tag: path: file: content: prop: link: task: "phrase" /regex/ -exclude OR |
| Slash commands | ✅ | Type `/` at line start: callout, task, table, code, math, mermaid… |
| Slides | ✅ | Split on `---` or headings, arrow keys |
| Sync | ⚠️ alternatives | ZIP export/import, GitHub guide, PWA offline. No hosted E2E sync — that is a paid server service in Obsidian too |
| Tags view | ✅ | Nested tag tree + rename tag everywhere |
| Templates | ✅ | `{{date}}`, `{{date:YYYY-MM-DD}}`, `{{time:HH:mm}}`, `{{title}}`, `{{cursor}}` |
| Unique note creator | ✅ | Time-coded title in `Unique/` |
| Web viewer | ✅ | Sandboxed iframe panel + clip-to-note; some sites block embedding |
| Word count | ✅ | Words, chars, reading time in the note header |
| Workspaces | ✅ | Save/load/delete tab+theme layouts |

Team-maintained extras also covered: **Importer** (ZIP, Markdown, HTML, CSV,
JSON, `.canvas`, `.base`) and **Maps** (offline lat/lng scatter from note
properties, no tile downloads).

Editor syntax: wikilinks/aliases/heading links/block refs `^id`, embeds,
callouts (foldable `[!note]-`), tasks + recurrence, tables, nested lists,
highlight, strikethrough, comments `%%…%%`, footnotes, inline/block math
(TeX subset rendered locally), Mermaid flowcharts (rendered to SVG locally),
syntax-highlighted code fences, YAML properties.

## Honest limits (not claimed)

- No native desktop/mobile apps — browser + installable PWA instead.
- No hosted sync or publish service, no community plugin marketplace, and
  arbitrary plugin code is refused (safe declarative extensions only).
- Vault storage is the browser's localStorage: export ZIPs regularly;
  very large attachment libraries belong in a native app.
- Math/Mermaid are local subsets (common TeX + flowchart syntax), not full
  KaTeX/Mermaid engines. Graph stays readable up to ~600 visible nodes —
  filter or group beyond that.
