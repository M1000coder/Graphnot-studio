# Import / export

## Export
**⬇ Export vault ZIP** downloads `graphnote-vault.zip`:
- one plain `.md` per note (folders preserved)
- `Canvas board.canvas` if the board has cards
- `Attachments/` for images/PDFs

Open it in Obsidian (Open folder as vault after unzipping), VS Code, or any Markdown tool.

## Import
**⬆ Import vault ZIP / .md** accepts:
- vault ZIPs (stored or deflated entries), including Obsidian vaults — `.obsidian/` and `__MACOSX` are skipped
- single/multiple `.md`, `.markdown`, `.txt` files
- `.canvas` boards
- images/PDFs inside a ZIP become attachments

Existing notes with the same path are replaced by the imported version. Export first if you want a backup of the current state.

## Format compatibility
Markdown + YAML frontmatter + `[[wikilinks]]` + `#tags` + callouts + tasks + `.canvas` JSON. No proprietary database: the files are the vault.
