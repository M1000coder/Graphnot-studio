# GitHub sync guide (free)

GraphNote Studio has no hosted sync service — by design. Use GitHub as versioned backup:

## Option A — private backup repo (recommended)
1. Create a **private** GitHub repository, e.g. `my-vault`.
2. In GraphNote: **⬇ Export vault ZIP**, unzip into the repo folder.
3. Commit and push. Repeat after big writing sessions; every export is a snapshot, Git keeps history.
4. On another device: download the repo ZIP from GitHub, **⬆ Import** it in GraphNote.

## Option B — publish notes
1. Export the vault into a public repo.
2. Enable **Settings → Pages → main / root** to serve the files, or use any static-site generator that reads Markdown.
3. Only publish notes you intend to make public — check attachments and frontmatter first.

## Safety
- Never commit API keys; GraphNote never stores or exports them.
- Keep personal vaults private. A public repo is public forever (forks, caches).
- The exported ZIP is plain files: if GraphNote disappeared tomorrow, your notes still open everywhere.
