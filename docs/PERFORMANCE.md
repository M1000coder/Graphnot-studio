# Performance

- **Index**: one pass over the vault builds links, backlinks, tags, graph and the search inverted index. Measured in tests: 2,000 notes indexed + searched in ~0.1 s.
- **Search**: inverted index with prefix matching; candidates intersect before scoring.
- **Graph**: force layout with distance cutoff; filter by tag or switch to local graph beyond ~600 visible nodes.
- **Storage**: localStorage (typically 5–10 MB). Text vaults of thousands of notes fit; heavy attachments do not — export ZIPs and keep big files in the exported `Attachments/` folder.
- **Rendering**: preview re-renders the current note only; tree/stats update incrementally per edit with debounced saves.

Honest ceiling: this is a browser app, not a native database. For 50k-note vaults with gigabytes of attachments, use the same Markdown files in a desktop tool — they import/export losslessly.


## v2 measured

10,000-note vault (100 folders, 20,000 links): index + inverted search index + search + operator search + graph groups ≈ **0.97 s** in Node test on the build machine. Tag extraction is cached per note during indexing; exact-term search uses the inverted index directly.
