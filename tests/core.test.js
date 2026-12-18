/* GraphNote Studio core tests — node tests/core.test.js */
'use strict';
const assert = require('assert');
const C = require('../core.js');
let passed = 0;
const t = (name, fn) => { fn(); passed++; console.log('ok -', name); };

const NOTES = [
  { path: 'Welcome.md', content: '---\nstatus: active\nrating: 5\ntags: [start]\n---\n# Welcome\nSee [[Graph]] and [[Missing Note]] and [[Folder/Deep|deep]]. #start\n- [ ] Ship it 📅 2026-12-20\n' },
  { path: 'Graph.md', content: '# Graph\nBack to [[Welcome]]. #visual\n' },
  { path: 'Folder/Deep.md', content: '---\naliases: [Deep Alias]\nstatus: draft\nrating: 2\n---\n# Deep\nLinks [[Deep Alias]] self and [[Graph]].\n' },
  { path: 'Orphan.md', content: '# Orphan\nNo links here. Just words about graphs and notes and linking ideas together daily.\n' }
];
const index = C.buildIndex(NOTES);

t('frontmatter parses scalars, lists, numbers', () => {
  const { props, body } = C.parseFrontmatter(NOTES[0].content);
  assert.strictEqual(props.status, 'active');
  assert.strictEqual(props.rating, 5);
  assert.deepStrictEqual(props.tags, ['start']);
  assert.ok(body.startsWith('# Welcome'));
});
t('wikilinks extract target/alias/embed/heading', () => {
  const links = C.extractWikilinks('[[A]] [[B|bee]] ![[C]] [[D#Head]]');
  assert.strictEqual(links.length, 4);
  assert.strictEqual(links[1].alias, 'bee');
  assert.strictEqual(links[2].embed, true);
  assert.strictEqual(links[3].heading, 'Head');
});
t('index resolves paths, titles, aliases; backlinks built', () => {
  assert.deepStrictEqual(index.links.get('Welcome.md').sort(), ['Folder/Deep.md', 'Graph.md']);
  assert.deepStrictEqual(index.backlinks.get('Graph.md').sort(), ['Folder/Deep.md', 'Welcome.md']);
  assert.strictEqual(index.resolve('Deep Alias').path, 'Folder/Deep.md');
  assert.deepStrictEqual(index.unresolved.get('Welcome.md'), ['Missing Note']);
});
t('graph nodes/edges/orphans', () => {
  assert.strictEqual(index.nodes.length, 4);
  assert.strictEqual(index.edges.length, 4);
  assert.deepStrictEqual(index.orphans, ['Orphan.md']);
});
t('local graph depth', () => {
  const g1 = C.localGraph(index, 'Welcome.md', 1);
  assert.strictEqual(g1.nodes.length, 3);
  const g2 = C.localGraph(index, 'Orphan.md', 2);
  assert.strictEqual(g2.nodes.length, 1);
});
t('tags from body and frontmatter', () => {
  assert.ok(index.tags.get('start').includes('Welcome.md'));
  assert.ok(index.tags.get('visual').includes('Graph.md'));
});
t('tasks extract done/due/priority', () => {
  const tasks = C.extractTasks('- [ ] A 📅 2026-12-20\n- [x] B\n- [ ] C 🔺', 'X.md');
  assert.strictEqual(tasks.length, 3);
  assert.strictEqual(tasks[0].due, '2026-12-20');
  assert.strictEqual(tasks[1].done, true);
  assert.strictEqual(tasks[2].priority, 'high');
});
t('search ranks title and finds tags', () => {
  const inv = C.buildSearchIndex(NOTES, index);
  const hits = C.search(NOTES, index, inv, 'graph');
  assert.strictEqual(hits[0].path, 'Graph.md');
  const tagHits = C.search(NOTES, index, inv, '#visual');
  assert.deepStrictEqual(tagHits.map(h => h.path), ['Graph.md']);
});
t('markdown renders wikilinks, tasks, tables, callouts, escapes html', () => {
  const html = C.markdownToHtml('# T\n[[Graph]] [[Nope]]\n- [x] done\n| a | b |\n|---|---|\n| 1 | 2 |\n> [!tip] Hey\n> body\n<script>alert(1)</script>', t2 => index.resolve(t2));
  assert.ok(html.includes('class="wikilink"'));
  assert.ok(html.includes('wikilink missing'));
  assert.ok(html.includes('type="checkbox" disabled checked'));
  assert.ok(html.includes('<table>'));
  assert.ok(html.includes('callout-tip'));
  assert.ok(!html.includes('<script>'));
});
t('templates and daily path', () => {
  assert.strictEqual(C.applyTemplate('# {{title}} {{date}}', { title: 'X', now: '2026-12-18T10:00:00Z' }), '# X 2026-12-18');
  assert.strictEqual(C.dailyPath('2026-12-18T10:00:00Z'), 'Daily/2026-12-18.md');
});
t('rename propagates wikilinks', () => {
  assert.strictEqual(C.renameInContent('[[Graph]] [[Graph|g]] ![[Graph]]', 'Graph', 'Network'),
    '[[Network]] [[Network|g]] ![[Network]]');
});
t('bases query where/tag/sort', () => {
  const rows = C.baseQuery(NOTES, index, { where: 'rating >= 4' });
  assert.deepStrictEqual(rows.map(r => r.path), ['Welcome.md']);
  const tagged = C.baseQuery(NOTES, index, { tag: 'start', sort: 'title' });
  assert.strictEqual(tagged.length, 1);
  const contains = C.baseQuery(NOTES, index, { where: 'status contains act' });
  assert.strictEqual(contains.length, 1);
});
t('canvas round-trips Obsidian shape', () => {
  const json = C.canvasToJson(
    [{ id: 'a', type: 'file', file: 'Welcome.md', x: 10, y: 20, w: 260, h: 160 },
     { id: 'b', type: 'text', text: 'Idea', x: 300, y: 20, w: 260, h: 160 }],
    [{ id: 'e1', from: 'a', to: 'b', label: 'leads to' }]);
  const parsed = JSON.parse(json);
  assert.strictEqual(parsed.nodes[0].type, 'file');
  assert.strictEqual(parsed.edges[0].fromNode, 'a');
  const back = C.canvasFromJson(json);
  assert.strictEqual(back.cards.length, 2);
  assert.strictEqual(back.edges[0].label, 'leads to');
});
t('zip write/read round-trip (vault export/import)', () => {
  const zip = C.zipWrite(NOTES.map(n => ({ path: n.path, content: n.content })));
  const entries = C.zipList(zip);
  assert.strictEqual(entries.length, 4);
  assert.strictEqual(new TextDecoder().decode(entries[0].data), NOTES[0].content);
  assert.strictEqual(entries[2].path, 'Folder/Deep.md');
});
t('crc32 known value', () => {
  assert.strictEqual(C.crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
});
t('related notes and local summary', () => {
  const rel = C.relatedNotes(NOTES, index, 'Welcome.md');
  assert.ok(rel.length >= 1);
  const summary = C.extractiveSummary('Graphs connect ideas. Notes link to other notes. Linking ideas daily builds a second brain over time. Cooking rice needs water and patience.', 2);
  assert.ok(summary.length > 20);
});
t('plugin validation accepts declarative, refuses code', () => {
  assert.strictEqual(C.validatePlugin({ id: 'ok-ext', name: 'OK', commands: [{ title: 'Go', action: 'graph' }] }).ok, true);
  assert.strictEqual(C.validatePlugin({ id: 'bad', name: 'Bad', code: 'alert(1)' }).ok, false);
  assert.strictEqual(C.validatePlugin({ id: 'bad2', name: 'Bad', commands: [{ title: 'X', action: 'eval' }] }).ok, false);
});
t('vault stats', () => {
  const s = C.vaultStats(NOTES, index);
  assert.strictEqual(s.notes, 4);
  assert.strictEqual(s.links, 4);
  assert.strictEqual(s.orphans, 1);
  assert.strictEqual(s.tasksOpen, 1);
  assert.strictEqual(s.unresolved, 1);
});
t('big vault performance smoke (2000 notes)', () => {
  const big = [];
  for (let i = 0; i < 2000; i++) {
    big.push({ path: 'N' + i + '.md', content: '# Note ' + i + '\nLinks [[N' + ((i + 1) % 2000) + ']] [[N' + ((i + 7) % 2000) + ']] #bulk topic' + (i % 50) + ' words about graphs notes ideas linking daily review capture connect.' });
  }
  const t0 = Date.now();
  const idx = C.buildIndex(big);
  const inv = C.buildSearchIndex(big, idx);
  const hits = C.search(big, idx, inv, 'graphs');
  const ms = Date.now() - t0;
  assert.strictEqual(idx.edges.length, 4000);
  assert.ok(hits.length > 0);
  assert.ok(ms < 5000, 'index+search took ' + ms + 'ms');
  console.log('   2000-note index+search:', ms + 'ms');
});


/* ---------- v2 ---------- */
t('property types, schema, setProperty', () => {
  assert.strictEqual(C.propertyType(5), 'number');
  assert.strictEqual(C.propertyType('2026-12-18'), 'date');
  assert.strictEqual(C.propertyType(true), 'checkbox');
  assert.strictEqual(C.propertyType(['a']), 'list');
  const schema = C.propertySchema(NOTES, index);
  assert.strictEqual(schema.status.count, 2);
  assert.strictEqual(schema.rating.type, 'number');
  const updated = C.setProperty(NOTES[0].content, 'status', 'done');
  assert.ok(updated.includes('status: done'));
  assert.ok(!C.setProperty(updated, 'status', '').includes('status:'));
});
t('search operators tag/path/prop/phrase/exclude/or/regex', () => {
  assert.deepStrictEqual(C.searchOperators(NOTES, index, 'tag:visual').map(r => r.path), ['Graph.md']);
  assert.deepStrictEqual(C.searchOperators(NOTES, index, 'path:Folder').map(r => r.path), ['Folder/Deep.md']);
  assert.deepStrictEqual(C.searchOperators(NOTES, index, 'prop:status=active').map(r => r.path), ['Welcome.md']);
  assert.ok(C.searchOperators(NOTES, index, '"graphs and notes"').length >= 1);
  assert.ok(!C.searchOperators(NOTES, index, 'graph -visual').some(r => r.path === 'Graph.md'));
  assert.ok(C.searchOperators(NOTES, index, 'orphan OR deep').length >= 2);
  assert.ok(C.searchOperators(NOTES, index, '/gra.*h/').length >= 1);
  assert.ok(C.searchOperators(NOTES, index, 'task:open').some(r => r.path === 'Welcome.md'));
});
t('recurring tasks next due + completion spawns next', () => {
  assert.deepStrictEqual(C.extractRecurrence('- [ ] Gym 🔁 every week 📅 2026-12-20'), { every: 1, unit: 'week' });
  assert.strictEqual(C.nextDueDate('2026-12-20', { every: 2, unit: 'week' }), '2027-01-03');
  assert.strictEqual(C.nextDueDate('2026-01-31', { every: 1, unit: 'month' }), '2026-03-03');
  const done = C.completeTaskLine('- [ ] Gym 🔁 every week 📅 2026-12-20', '2026-12-18');
  assert.strictEqual(done.lines.length, 2);
  assert.ok(done.lines[0].includes('[x]'));
  assert.ok(done.lines[1].includes('[ ]') && done.lines[1].includes('2026-12-27'));
});
t('graph groups + filters + max nodes', () => {
  const byFolder = C.graphGroups(index, 'folder');
  assert.ok(byFolder.some(g => g.name === 'Folder' && g.count === 1));
  const byTag = C.graphGroups(index, 'tag');
  assert.ok(byTag.some(g => g.name === 'visual'));
  const noOrphans = C.filterGraph({ nodes: index.nodes, edges: index.edges }, { hideOrphans: true });
  assert.ok(!noOrphans.nodes.some(n => n.id === 'Orphan.md'));
  const capped = C.filterGraph({ nodes: index.nodes, edges: index.edges }, { maxNodes: 2 });
  assert.strictEqual(capped.nodes.length, 2);
});
t('bases group rows + cover', () => {
  const rows = C.baseQuery(NOTES, index, {});
  const groups = C.groupRows(rows, 'status');
  assert.ok(groups.some(g => g.name === 'active'));
  assert.strictEqual(C.coverOf({ content: '![x](https://example.com/a.png)' }), 'https://example.com/a.png');
});
t('canvas group/link/media round-trip', () => {
  const json = C.canvasToJson([
    { id: 'g', type: 'group', label: 'Plan', x: 0, y: 0, w: 500, h: 300 },
    { id: 'l', type: 'link', url: 'https://example.com', x: 10, y: 10, w: 260, h: 120 }
  ], []);
  const back = C.canvasFromJson(json);
  assert.strictEqual(back.cards[0].type, 'group');
  assert.strictEqual(back.cards[0].label, 'Plan');
  assert.strictEqual(back.cards[1].url, 'https://example.com');
});
t('media links pdf page + audio + annotation', () => {
  const media = C.extractMediaLinks('![[Book.pdf#page=12]] ![[Voice.mp3]] [[Pic.png]]');
  assert.strictEqual(media.length, 3);
  assert.strictEqual(media[0].kind, 'pdf'); assert.strictEqual(media[0].page, 12);
  assert.strictEqual(media[1].kind, 'audio');
  assert.ok(C.pdfAnnotationNote('Book.pdf', 12, 'quote').includes('#page=12'));
});
t('live preview blocks mark active raw block', () => {
  const blocks = C.livePreviewBlocks('# Title\n\nPara **bold**\n\n- item', 2, t2 => index.resolve(t2));
  assert.strictEqual(blocks.length, 3);
  assert.strictEqual(blocks[1].active, true);
  assert.ok(blocks[1].html.includes('<strong>bold</strong>'));
});
t('snapshots, diff, snapshotDiff', () => {
  const snap = C.makeSnapshot(NOTES, 'before', '2026-12-18T00:00:00Z');
  const changed = NOTES.map(n => n.path === 'Graph.md' ? { ...n, content: n.content + '\nNew line' } : n)
    .concat({ path: 'New.md', content: '# New' });
  const d = C.snapshotDiff(snap, changed);
  assert.deepStrictEqual(d.added, ['New.md']);
  assert.deepStrictEqual(d.changed, ['Graph.md']);
  const lines = C.diffLines('a\nb\nc', 'a\nx\nc\nd');
  assert.ok(lines.some(l => l.type === 'add' && l.text === 'x'));
  assert.ok(lines.some(l => l.type === 'del' && l.text === 'b'));
});
t('publish html + clipper + bookmarklet', () => {
  const html = C.publishHtml(NOTES, index, 'My vault');
  assert.ok(html.includes('<!doctype html>') && html.includes('Welcome') && html.includes('<nav>'));
  const clip = C.clipToNote({ title: 'Cool Page', url: 'https://example.com', text: 'Hello world', at: '2026-12-18' });
  assert.strictEqual(clip.path, 'Clippings/Cool Page.md');
  assert.ok(clip.content.includes('source: https://example.com'));
  assert.ok(C.bookmarkletCode('https://example.com/app').startsWith('javascript:'));
});
t('custom CSS sanitized + builtin plugins + flashcards + kanban', () => {
  const css = C.sanitizeCss('@import "evil.css"; body{background:url(javascript:alert(1))} #preview{color:red}');
  assert.ok(!css.includes('@import') && !css.includes('javascript:') && css.includes('color:red'));
  assert.ok(C.BUILTIN_PLUGINS.length >= 20);
  assert.deepStrictEqual(C.flashcardsFromNote('Capital of France :: Paris'), [{ front: 'Capital of France', back: 'Paris' }]);
  const k = C.kanbanFromTasks(C.extractTasks('- [ ] A\n- [ ] B 📅 2026-12-20\n- [x] C', 'X.md'));
  assert.strictEqual(k.todo.length, 1); assert.strictEqual(k.scheduled.length, 1); assert.strictEqual(k.done.length, 1);
});
t('big vault performance smoke (10000 notes)', () => {
  const big = [];
  for (let i = 0; i < 10000; i++) {
    big.push({ path: 'Folder' + (i % 100) + '/N' + i + '.md',
      content: '---\nstatus: ' + (i % 3 ? 'active' : 'draft') + '\nrating: ' + (i % 5) + '\n---\n# Note ' + i +
        '\nLinks [[N' + ((i + 1) % 10000) + ']] [[N' + ((i + 7) % 10000) + ']] #bulk topic' + (i % 50) +
        ' words about graphs notes ideas linking daily review capture connect second brain.' });
  }
  const t0 = Date.now();
  const idx = C.buildIndex(big);
  const inv = C.buildSearchIndex(big, idx);
  const hits = C.search(big, idx, inv, 'graphs');
  const ops = C.searchOperators(big, idx, 'tag:bulk prop:status=active');
  const groups = C.graphGroups(idx, 'folder');
  const ms = Date.now() - t0;
  assert.strictEqual(idx.nodes.length, 10000);
  assert.strictEqual(idx.edges.length, 20000);
  assert.ok(hits.length > 0 && ops.length > 0 && groups.length === 100);
  assert.ok(ms < 10000, '10000-note index+search took ' + ms + 'ms');
  console.log('   10000-note index+search+operators:', ms + 'ms');
});

t('v3 math, mermaid, code highlight, footnotes, comments, block refs', () => {
  const html = C.markdownToHtml('# T\n\n$E = mc^2$ and $$\\frac{a}{b}$$\n\nText[^1] %%hidden%%\n\n[^1]: Source\n\n```mermaid\ngraph TD\n  A[Start] -->|go| B[End]\n```\n\n```js\nconst s = "class"; // return\n```\n\nA paragraph ^abc123\n');
  assert.ok(html.includes('mc<sup>2</sup>') && html.includes('class="frac"'));
  assert.ok(html.includes('Start') && html.includes('End') && html.includes('<svg'));
  assert.ok(html.includes('tok-kw') && html.includes('tok-str') && html.includes('tok-com'));
  assert.ok(html.includes('footnote-ref') && html.includes('Source') && !html.includes('hidden'));
  assert.ok(html.includes('block-abc123'));
  assert.deepStrictEqual(C.extractFootnotes('x[^a]\n\n[^a]: hi'), [{ id: 'a', text: 'hi' }]);
  assert.strictEqual(C.extractBlockRefs('para ^x1')[0].id, 'x1');
});
t('v3 bases formulas, summaries, .base parse', () => {
  assert.strictEqual(C.evalFormula('rating * 2 + 1', { rating: 4 }), 9);
  assert.strictEqual(C.evalFormula('if(rating >= 4, "top", "low")', { rating: 5 }), 'top');
  assert.strictEqual(C.evalFormula('concat(title, "!")', { title: 'Hi' }), 'Hi!');
  assert.strictEqual(C.evalFormula('daysbetween("2026-12-01", "2026-12-11")', {}), 10);
  assert.strictEqual(C.evalFormula('1 / 0', {}), 0);
  const notes = [
    { path: 'A.md', content: '---\nrating: 5\nstatus: active\n---\n# A' },
    { path: 'B.md', content: '---\nrating: 3\nstatus: active\n---\n# B' }
  ];
  const idx = C.buildIndex(notes);
  const rows = C.baseQuery(notes, idx, { formulas: { score: 'rating * 2' } });
  assert.strictEqual(rows.find(r => r.title === 'A').score, 10);
  const sum = C.baseSummaries(rows, 'rating');
  assert.strictEqual(sum.sum, 8); assert.strictEqual(sum.avg, 4);
  const parsed = C.parseBaseFile('filters:\n  - status = active\nformulas:\n  score: rating * 2\nviews:\n  - type: cards\n');
  assert.strictEqual(parsed.filters, 'status = active');
  assert.strictEqual(parsed.formulas.score, 'rating * 2');
  assert.strictEqual(parsed.views[0].type, 'cards');
});
t('v3 composer, slides, unique, bookmarks, commands, workspaces', () => {
  assert.strictEqual(C.mergeNotes('# A\n', '# B\n'), '# A\n\n# B\n');
  const parts = C.splitNote('# A\ntext\n\n## Part two\nmore', 'Part two');
  assert.strictEqual(parts.title, 'Part two');
  assert.ok(parts.head.includes('# A') && parts.tail.includes('more'));
  assert.strictEqual(C.slidesFromNote('# One\nx\n---\n# Two\ny').length, 2);
  assert.ok(C.uniqueNotePath([], '2026-12-18T10:30:00').startsWith('Unique/2026-12-18'));
  let bm = C.toggleBookmark([], { type: 'note', target: 'A.md', title: 'A' });
  assert.strictEqual(bm.length, 1);
  bm = C.toggleBookmark(bm, { type: 'note', target: 'A.md', title: 'A' });
  assert.strictEqual(bm.length, 0);
  assert.ok(C.filterCommands('graph').length >= 1 && C.COMMANDS.length >= 25);
  assert.ok(C.SLASH_COMMANDS.length >= 10);
  const ws = C.makeWorkspace('Focus', { open: ['A.md'], current: 'A.md', theme: 'dark' });
  assert.strictEqual(ws.name, 'Focus');
  assert.ok(C.CORE_PLUGINS.length >= 28);
});
t('v3 unlinked mentions, tag tree/rename, properties view', () => {
  const notes = [
    { path: 'Graph view.md', content: '# Graph view\n#visual/graph' },
    { path: 'Other.md', content: 'I love Graph view a lot. #visual' },
    { path: 'Linked.md', content: 'See [[Graph view]]' }
  ];
  const idx = C.buildIndex(notes);
  const un = C.unlinkedMentions(notes, idx, 'Graph view.md');
  assert.deepStrictEqual(un.map(u => u.path), ['Other.md']);
  const tree = C.tagTree(idx);
  assert.ok(tree.visual.count >= 2 && tree.visual.children.graph.count === 1);
  assert.strictEqual(C.renameTag('a #old b #old/sub', 'old', 'new'), 'a #new b #old/sub');
  const pv = C.propertiesView(
    [{ path: 'A.md', content: '---\nrating: 5\n---\n# A' },
     { path: 'B.md', content: '---\nrating: high\n---\n# B' }],
    C.buildIndex([{ path: 'A.md', content: '---\nrating: 5\n---\n# A' },
                  { path: 'B.md', content: '---\nrating: high\n---\n# B' }]));
  assert.ok(pv[0].inconsistent);
});
t('v3 importer, maps, find-replace, stats, template formats', () => {
  const md = C.htmlToMarkdown('<h1>Title</h1><p>Hello <strong>world</strong> <a href="https://x.test">link</a></p><ul><li>One</li></ul>');
  assert.ok(md.includes('# Title') && md.includes('**world**') && md.includes('[link](https://x.test)') && md.includes('- One'));
  assert.ok(C.csvToMarkdownTable('a,b\n1,2').includes('| a | b |'));
  const notes = [{ path: 'Paris.md', content: '---\nlat: 48.85\nlng: 2.35\n---\n# Paris' },
                 { path: 'No.md', content: '# No' }];
  const pts = C.mapPoints(notes, C.buildIndex(notes));
  assert.strictEqual(pts.length, 1); assert.strictEqual(pts[0].title, 'Paris');
  const fr = C.findReplace('cat Cat dog', 'cat', 'fox');
  assert.strictEqual(fr.count, 2); assert.strictEqual(fr.content, 'fox fox dog');
  const st = C.textStats('One two three. Four five!');
  assert.strictEqual(st.words, 5); assert.strictEqual(st.sentences, 2);
  assert.strictEqual(C.applyTemplate('{{date:YYYY/MM/DD}}', { now: '2026-12-18T10:00:00' }), '2026/12/18');
});

console.log('\n' + passed + '/' + passed + ' tests passed');
