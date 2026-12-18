/* GraphNote Studio app — local-first connected notes. Original implementation. */
(function () {
  'use strict';
  const C = window.GraphNoteCore;
  const $ = id => document.getElementById(id);
  const LS_KEY = 'graphnote-studio-v1';

  const SAMPLE = [
    { path: 'Welcome.md', content: '---\nstatus: active\nrating: 5\ntags: [start, guide]\n---\n# Welcome to GraphNote Studio 🕸️\n\nA free, local-first home for connected notes. Everything lives in your browser; export a ZIP any time and it opens in [[Obsidian compatibility|any Markdown tool]].\n\n## Start here\n- Link ideas with [[Wikilinks]] and watch the [[Graph view]] grow\n- Capture today in a [[Daily notes]] page\n- Plan with [[Tasks and calendar]]\n- Organise visually on the [[Canvas boards]]\n- Query properties with [[Bases]]\n\n> [!tip] Press Ctrl/Cmd+K to jump to any note, or create it on the spot.\n\n#start #guide\n' },
    { path: 'Concepts/Wikilinks.md', content: '# Wikilinks\n\nWrite `[[Note name]]`, `[[Note name|alias]]`, `[[Note name#Heading]]` or embed with `![[Note name]]`.\n\nEvery link creates a **backlink** on the target and an edge in the [[Graph view]]. Links to notes that do not exist yet show in red — click one to create it. That is how a [[Second brain]] grows: write first, connect as you go.\n\n#concepts\n' },
    { path: 'Concepts/Graph view.md', content: '# Graph view\n\nThe graph draws every note as a node and every [[Wikilinks|wikilink]] as an edge.\n\n- **Global** shows the whole vault\n- **Local** shows the neighbourhood of the current note, depth 1–4\n- Filter by #tag, hide orphans, drag nodes, scroll to zoom\n\nClusters reveal themes; orphans reveal ideas waiting for a connection back to [[Welcome]].\n\n#concepts #visual\n' },
    { path: 'Concepts/Second brain.md', content: '---\nstatus: active\nrating: 4\n---\n# Second brain\n\nCapture → connect → review. Notes gain value from their links, not their folders.\n\nRelated: [[Wikilinks]], [[Daily notes]], [[Bases]], [[Canvas boards]].\n\n#concepts #method\n' },
    { path: 'Guides/Daily notes.md', content: '# Daily notes\n\nOne note per day, created from a template with tasks, gratitude and links to projects.\n\n- [ ] Review yesterday 📅 ' + new Date().toISOString().slice(0, 10) + '\n- [x] Open GraphNote Studio\n\nDaily notes feed [[Tasks and calendar]] and keep [[Second brain]] alive.\n\n#guide\n' },
    { path: 'Guides/Tasks and calendar.md', content: '# Tasks and calendar\n\nAny `- [ ]` checkbox anywhere in the vault appears in the Tasks view. Add a due date with 📅 YYYY-MM-DD.\n\n- [ ] Try the graph view 📅 ' + new Date().toISOString().slice(0, 10) + '\n- [ ] Export a vault ZIP\n- [x] Read [[Welcome]]\n\n#guide #tasks\n' },
    { path: 'Guides/Canvas boards.md', content: '# Canvas boards\n\nArrange note cards and text cards freely, connect them with arrows, export as `.canvas` (compatible with Obsidian Canvas).\n\nGreat for planning [[Second brain]] projects or mapping [[Graph view]] clusters by hand.\n\n#guide #visual\n' },
    { path: 'Guides/Bases.md', content: '---\nstatus: active\nrating: 5\n---\n# Bases\n\nBases turn note properties (frontmatter) into tables. Try `status = active` or `rating >= 4`.\n\nProperties live at the top of a note:\n\n```\n---\nstatus: active\nrating: 5\n---\n```\n\n#guide #data\n' },
    { path: 'Guides/Obsidian compatibility.md', content: '# Obsidian compatibility\n\nGraphNote Studio is an original, free, open-source tool — not affiliated with Obsidian. It speaks the same open formats:\n\n- Plain **Markdown** files with YAML frontmatter\n- **[[Wikilinks]]**, #tags, callouts, tasks\n- **.canvas** JSON boards\n- Vault **ZIP** import/export\n\nMove your vault between tools whenever you like. Your notes are yours.\n\n#guide\n' },
    { path: 'Templates/Daily template.md', content: '# {{date}}\n\n## Focus\n- [ ] \n\n## Notes\n\n## Gratitude\n- \n\n[[Welcome]]\n' },
    { path: 'Templates/Project template.md', content: '---\nstatus: active\nrating: 3\ndate: {{date}}\n---\n# {{title}}\n\n## Goal\n\n## Next actions\n- [ ] First step 📅 {{date}}\n\n## Links\n- [[Second brain]]\n' }
  ];

  let state = load() || {
    notes: SAMPLE, attachments: {}, canvas: { cards: [], edges: [] },
    open: ['Welcome.md'], current: 'Welcome.md', theme: 'dark', plugins: [], snapshots: [], customCss: '', canvasZoom: 1, pane2: ''
  };
  let index = null, searchInv = null, mode = 'split', saveTimer = null;
  let graphSim = null, connectFrom = null, calCursor = new Date(), liveLine = 0;
  state.snapshots = state.snapshots || []; state.customCss = state.customCss || ''; state.canvasZoom = state.canvasZoom || 1;

  function load() {
    try { const raw = localStorage.getItem(LS_KEY); return raw ? JSON.parse(raw) : null; }
    catch (e) { return null; }
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(LS_KEY, JSON.stringify(state)); }
      catch (e) { toast('⚠️ Browser storage full — export a ZIP now'); }
    }, 250);
  }
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), 2600);
  }
  const noteByPath = p => state.notes.find(n => n.path === p);
  const currentNote = () => noteByPath(state.current);

  function rebuild() {
    index = C.buildIndex(state.notes);
    searchInv = C.buildSearchIndex(state.notes, index);
  }

  /* ---------- rendering ---------- */
  function renderTree() {
    const folders = new Map();
    state.notes.forEach(n => {
      const f = C.folderOf(n.path) || '(root)';
      if (!folders.has(f)) folders.set(f, []);
      folders.get(f).push(n);
    });
    let html = '';
    [...folders.keys()].sort().forEach(f => {
      html += `<div class="tree-folder">📁 ${C.esc(f)}</div>`;
      folders.get(f).sort((a, b) => a.path.localeCompare(b.path)).forEach(n => {
        html += `<div class="tree-note${n.path === state.current ? ' active' : ''}" data-open="${C.esc(n.path)}" title="${C.esc(n.path)}">📄 ${C.esc(C.titleOf(n.path))}</div>`;
      });
    });
    $('fileTree').innerHTML = html || '<p class="muted">No notes yet.</p>';
    const tags = [...index.tags.entries()].sort((a, b) => b[1].length - a[1].length);
    $('tagCloud').innerHTML = tags.map(([t, ps]) =>
      `<span class="tag-chip" data-tag="${C.esc(t)}">#${C.esc(t)} ${ps.length}</span>`).join('') || '<span class="muted small">No tags yet</span>';
    const s = C.vaultStats(state.notes, index);
    $('vaultStats').textContent = `${s.notes} notes · ${s.words.toLocaleString()} words · ${s.links} links · ${s.tags} tags · ${s.orphans} orphans · ${s.tasksOpen} open tasks`;
  }
  function renderTabs() {
    $('tabsBar').innerHTML = state.open.map(p =>
      `<span class="tab${p === state.current ? ' active' : ''}" data-open="${C.esc(p)}">${C.esc(C.titleOf(p))}<span class="x" data-close="${C.esc(p)}">×</span></span>`).join('');
  }
  function renderNote() {
    const n = currentNote();
    if (!n) return;
    $('noteTitle').value = C.titleOf(n.path);
    $('noteMeta').textContent = n.path + ' · ' + C.wordCount(n.content) + ' words';
    if (document.activeElement !== $('editor')) $('editor').value = n.content;
    $('preview').innerHTML = C.markdownToHtml(n.content, t => index.resolve(t));
    // embeds: inline target preview
    $('preview').querySelectorAll('.embed').forEach(el => {
      const hit = index.resolve(el.dataset.embed);
      if (hit) el.innerHTML = '⧉ <strong>' + C.esc(C.titleOf(hit.path)) + '</strong><br>' +
        C.esc(C.extractiveSummary(hit.content, 1).slice(0, 220));
    });
    const parsed = index.parsed.get(n.path) || { props: {}, body: '' };
    $('outline').innerHTML = C.extractHeadings(parsed.body).map(h =>
      `<div class="link-item" style="padding-left:${0.45 + (h.level - 1) * 0.8}em">${C.esc(h.text)}</div>`).join('') || '<span class="muted small">No headings</span>';
    const linkList = paths => paths.length ? paths.map(p =>
      `<div class="link-item" data-open="${C.esc(p)}">📄 ${C.esc(C.titleOf(p))}</div>`).join('') : '<span class="muted small">None</span>';
    $('outgoing').innerHTML = linkList(index.links.get(n.path) || []);
    $('backlinks').innerHTML = linkList(index.backlinks.get(n.path) || []);
    const missing = index.unresolved.get(n.path) || [];
    $('unresolved').innerHTML = missing.length ? missing.map(t =>
      `<div class="link-item" data-create="${C.esc(t)}">＋ Create “${C.esc(t)}”</div>`).join('') : '<span class="muted small">All links resolve 🎉</span>';
    const props = parsed.props;
    $('props').innerHTML = (Object.keys(props).length ? Object.entries(props).map(([k, v]) =>
      `<div class="prop-row"><span class="muted">${C.esc(k)} <em>${C.propertyType(v)}</em></span>
       <span class="prop-edit"><input data-prop="${C.esc(k)}" value="${C.esc(Array.isArray(v) ? v.join(', ') : v)}"></span></div>`).join('')
      : '<span class="muted small">Add YAML frontmatter to use Bases.</span>') +
      '<div class="prop-edit"><input id="newPropKey" placeholder="new property"><input id="newPropVal" placeholder="value"><button id="btnAddProp">＋</button></div>';
    $('props').querySelectorAll('[data-prop]').forEach(inp => inp.onchange = () => {
      const n2 = currentNote();
      n2.content = C.setProperty(n2.content, inp.dataset.prop, inp.value);
      $('editor').value = n2.content; renderAll(); toast('Property updated');
    });
    const addBtn = $('btnAddProp');
    if (addBtn) addBtn.onclick = () => {
      const k = $('newPropKey').value.trim(), v = $('newPropVal').value.trim();
      if (!k) return;
      const n2 = currentNote();
      n2.content = C.setProperty(n2.content, k, v);
      $('editor').value = n2.content; renderAll();
    };
    renderLive(); renderPane2();
    const unlinked = C.unlinkedMentions(state.notes, index, n.path);
    $('unlinked').innerHTML = unlinked.length ? unlinked.map(u =>
      `<div class="link-item" data-open="${C.esc(u.path)}">💬 ${C.esc(u.title)}</div>`).join('')
      : '<span class="muted small">No unlinked mentions</span>';
    const fns = C.extractFootnotes(n.content);
    $('footnotes').innerHTML = fns.length ? fns.map(f =>
      `<div class="small"><strong>[${C.esc(f.id)}]</strong> ${C.esc(f.text)}</div>`).join('')
      : '<span class="muted small">None — write [^1] + [^1]: source</span>';
    const stats = C.textStats(n.content);
    $('noteMeta').textContent = n.path + ' · ' + stats.words + ' words · ' + stats.chars +
      ' chars · ~' + stats.readingMinutes + ' min read';
    $('related').innerHTML = C.relatedNotes(state.notes, index, n.path, 6).map(r =>
      `<div class="link-item" data-open="${C.esc(r.path)}">✨ ${C.esc(r.title)} <span class="muted small">${r.sharedTags.map(t => '#' + t).join(' ')}</span></div>`).join('')
      || '<span class="muted small">Link or tag notes to see relatives.</span>';
  }
  function renderAll() { rebuild(); renderTree(); renderTabs(); renderNote(); save(); }

  function showView(name) {
    ['Graph', 'Canvas', 'Bases', 'Tasks', 'AI', 'History', 'Publish'].forEach(v =>
      $('view' + v).classList.toggle('hidden', v !== name));
    $('editorWrap').classList.toggle('hidden', !!name);
    $('noteHead').classList.toggle('hidden', !!name);
    if (name === 'Graph') startGraph();
    if (name === 'Canvas') renderCanvas();
    if (name === 'Tasks') renderTasks();
    if (name === 'Bases') runBase();
    if (name === 'History') renderHistory();
    if (name === 'Publish') renderPublish();
  }
  const showEditor = () => showView(null);

  /* ---------- note operations ---------- */
  function openNote(path) {
    if (!noteByPath(path)) return;
    state.current = path;
    if (!state.open.includes(path)) state.open.push(path);
    showEditor(); renderAll();
  }
  function createNote(path, content) {
    let p = path.endsWith('.md') ? path : path + '.md';
    if (noteByPath(p)) { openNote(p); return p; }
    state.notes.push({ path: p, content: content != null ? content : '# ' + C.titleOf(p) + '\n\n' });
    openNote(p);
    toast('Created ' + p);
    return p;
  }
  function newNoteDialog(folder) {
    const name = prompt('Note name (folders with / work too):', (folder ? folder + '/' : '') + 'Untitled');
    if (name) createNote(name.trim());
  }
  function renameCurrent() {
    const n = currentNote(); if (!n) return;
    const next = prompt('Rename note (wikilinks everywhere will update):', C.titleOf(n.path));
    if (!next || next.trim() === C.titleOf(n.path)) return;
    const oldTitle = C.titleOf(n.path);
    const folder = C.folderOf(n.path);
    const newPath = (folder ? folder + '/' : '') + next.trim() + '.md';
    if (noteByPath(newPath)) { toast('A note with that name exists'); return; }
    state.notes.forEach(x => { x.content = C.renameInContent(x.content, oldTitle, next.trim()); });
    n.path = newPath;
    state.open = state.open.map(p => p === state.current ? newPath : p);
    state.current = newPath;
    renderAll(); toast('Renamed + links updated');
  }
  function deleteCurrent() {
    const n = currentNote(); if (!n) return;
    if (!confirm('Delete “' + n.path + '”? Export a ZIP first if unsure.')) return;
    state.notes = state.notes.filter(x => x.path !== n.path);
    state.open = state.open.filter(p => p !== n.path);
    state.current = state.open[0] || (state.notes[0] && state.notes[0].path) || '';
    if (!state.notes.length) state.notes.push({ path: 'Welcome.md', content: '# Welcome\n' }), state.current = 'Welcome.md', state.open = ['Welcome.md'];
    renderAll();
  }
  function dailyNote(date) {
    const path = C.dailyPath(date);
    if (!noteByPath(path)) {
      const tpl = noteByPath('Templates/Daily template.md');
      createNote(path, tpl ? C.applyTemplate(tpl.content, { title: C.titleOf(path), now: date }) : '# ' + C.titleOf(path) + '\n\n- [ ] \n');
    } else openNote(path);
  }
  function insertTemplate() {
    const templates = state.notes.filter(n => C.folderOf(n.path) === 'Templates');
    if (!templates.length) { toast('No notes in Templates/ folder'); return; }
    const pick = prompt('Template name:\n' + templates.map(t => '- ' + C.titleOf(t.path)).join('\n'), C.titleOf(templates[0].path));
    const tpl = templates.find(t => C.titleOf(t.path).toLowerCase() === String(pick || '').toLowerCase());
    if (!tpl) return;
    const n = currentNote();
    n.content += '\n' + C.applyTemplate(tpl.content, { title: C.titleOf(n.path) });
    renderAll();
  }

  /* ---------- search / quick switcher ---------- */
  function runSearch() {
    const q = $('searchBox').value;
    const hits = /(tag|path|file|content|prop|folder|link|task):|\sOR\s|"[^"]+"|\s-[a-z]/i.test(q) ? C.searchOperators(state.notes, index, q, 30) : C.search(state.notes, index, searchInv, q, 30);
    $('searchResults').innerHTML = q.trim() ? hits.map(h =>
      `<div class="hit" data-open="${C.esc(h.path)}"><strong>${C.esc(h.title)}</strong><div class="muted small">${C.esc(h.snippet)}</div></div>`).join('')
      || '<p class="muted small">No matches.</p>' : '';
  }
  function quickSwitcher() {
    if (typeof paletteMode !== 'undefined') paletteMode = 'notes';
    $('quickInput').placeholder = 'Open note… (type to filter, Enter to open/create)';
    $('quickSwitcher').classList.remove('hidden');
    $('quickInput').value = ''; renderQuick(''); $('quickInput').focus();
  }
  function renderQuick(q) {
    const hits = q ? C.search(state.notes, index, searchInv, q, 12)
      : state.notes.slice(0, 12).map(n => ({ path: n.path, title: C.titleOf(n.path) }));
    $('quickList').innerHTML = hits.map((h, i) =>
      `<div class="hit${i === 0 ? ' sel' : ''}" data-open="${C.esc(h.path)}">📄 ${C.esc(h.title)} <span class="muted small">${C.esc(h.path)}</span></div>`).join('')
      + (q ? `<div class="hit" data-create="${C.esc(q)}">＋ Create “${C.esc(q)}”</div>` : '');
  }

  /* ---------- graph ---------- */
  function graphData() {
    const scope = document.querySelector('input[name="graphScope"]:checked').value;
    let data = scope === 'local' && state.current
      ? C.localGraph(index, state.current, Number($('graphDepth').value) || 2)
      : { nodes: index.nodes, edges: index.edges };
    const filter = $('graphFilter').value.trim().toLowerCase();
    if (filter) {
      const keep = new Set(data.nodes.filter(n =>
        n.label.toLowerCase().includes(filter.replace(/^#/, '')) ||
        n.tags.some(t => t.includes(filter.replace(/^#/, '')))).map(n => n.id));
      data = { nodes: data.nodes.filter(n => keep.has(n.id)), edges: data.edges.filter(e => keep.has(e.source) && keep.has(e.target)) };
    }
    const groupBy = $('graphGroupBy') ? $('graphGroupBy').value : '';
    if (groupBy) {
      const groups = C.graphGroups(index, groupBy);
      const pick = $('graphGroupPick');
      const current = pick.value;
      pick.innerHTML = '<option value="">All groups</option>' + groups.map(g =>
        `<option value="${C.esc(g.name)}">${C.esc(g.name)} (${g.count})</option>`).join('');
      pick.value = current;
      $('graphLegend').innerHTML = groups.slice(0, 12).map(g =>
        `<span class="tag-chip">${C.esc(g.name)} ${g.count}</span>`).join('');
      const chosen = groups.find(g => g.name === pick.value);
      if (chosen) data = C.filterGraph(data, { groupIds: chosen.ids });
    } else if ($('graphLegend')) $('graphLegend').innerHTML = '';
    data = C.filterGraph(data, {
      hideOrphans: !$('graphOrphans').checked,
      maxNodes: Number(($('graphMax') || {}).value) || 600
    });
    return data;
  }
  function startGraph() {
    const canvas = $('graphCanvas');
    const data = graphData();
    const W = canvas.clientWidth || 900, H = Math.max(420, canvas.clientHeight || 520);
    canvas.width = W * devicePixelRatio; canvas.height = H * devicePixelRatio;
    const nodes = data.nodes.map((n, i) => ({
      ...n,
      x: W / 2 + Math.cos(i * 2.4) * (60 + (i % 7) * 34),
      y: H / 2 + Math.sin(i * 2.4) * (50 + (i % 5) * 30),
      vx: 0, vy: 0, r: 5 + Math.min(14, n.degree * 2.2)
    }));
    const byId = new Map(nodes.map(n => [n.id, n]));
    const edges = data.edges.filter(e => byId.has(e.source) && byId.has(e.target));
    graphSim = { canvas, nodes, edges, byId, W, H, zoom: 1, panX: 0, panY: 0, drag: null, hover: null, raf: 0 };
    const step = () => {
      const g = graphSim; if (!g) return;
      // repulsion (grid-free O(n²) is fine to ~600 nodes; sample beyond)
      const ns = g.nodes;
      for (let i = 0; i < ns.length; i++) {
        for (let j = i + 1; j < ns.length; j++) {
          const a = ns[i], b = ns[j];
          let dx = a.x - b.x, dy = a.y - b.y;
          let d2 = dx * dx + dy * dy || 1;
          if (d2 > 90000) continue;
          const f = 2600 / d2, d = Math.sqrt(d2);
          dx /= d; dy /= d;
          a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
        }
      }
      g.edges.forEach(e => {
        const a = g.byId.get(e.source), b = g.byId.get(e.target);
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
        const f = (d - 130) * 0.012;
        a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f;
      });
      ns.forEach(n => {
        if (g.drag === n) return;
        n.vx += (g.W / 2 - n.x) * 0.002; n.vy += (g.H / 2 - n.y) * 0.002;
        n.vx *= 0.82; n.vy *= 0.82; n.x += n.vx; n.y += n.vy;
      });
      drawGraph();
      g.raf = requestAnimationFrame(step);
    };
    cancelAnimationFrame(graphSim.raf || 0);
    step();
  }
  function drawGraph() {
    const g = graphSim; if (!g) return;
    const ctx = g.canvas.getContext('2d');
    const styles = getComputedStyle(document.body);
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.clearRect(0, 0, g.W, g.H);
    ctx.translate(g.panX, g.panY); ctx.scale(g.zoom, g.zoom);
    ctx.strokeStyle = styles.getPropertyValue('--border'); ctx.lineWidth = 1.2;
    g.edges.forEach(e => {
      const a = g.byId.get(e.source), b = g.byId.get(e.target);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    });
    g.nodes.forEach(n => {
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = n.id === state.current ? styles.getPropertyValue('--accent2')
        : g.hover === n ? styles.getPropertyValue('--accent') : styles.getPropertyValue('--panel2');
      ctx.fill();
      ctx.strokeStyle = styles.getPropertyValue('--accent'); ctx.stroke();
      ctx.fillStyle = styles.getPropertyValue('--text');
      ctx.font = '12px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(n.label.slice(0, 26), n.x, n.y + n.r + 14);
    });
  }
  function graphPointer(e) {
    const g = graphSim, rect = g.canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left - g.panX) / g.zoom, y: (e.clientY - rect.top - g.panY) / g.zoom };
  }

  /* ---------- canvas board ---------- */
  function renderCanvas() {
    const board = $('canvasBoard');
    board.querySelectorAll('.card').forEach(el => el.remove());
    const svg = $('canvasEdges');
    const byId = new Map(state.canvas.cards.map(c => [c.id, c]));
    svg.setAttribute('viewBox', `0 0 ${board.clientWidth} ${board.clientHeight}`);
    svg.innerHTML = state.canvas.edges.map(e => {
      const a = byId.get(e.from), b = byId.get(e.to);
      if (!a || !b) return '';
      return `<line x1="${a.x + 130}" y1="${a.y + 55}" x2="${b.x + 130}" y2="${b.y + 55}" stroke="var(--accent)" stroke-width="2" marker-end="url(#arr)"/>` +
        (e.label ? `<text x="${(a.x + b.x) / 2 + 130}" y="${(a.y + b.y) / 2 + 50}" fill="var(--muted)" font-size="12">${C.esc(e.label)}</text>` : '');
    }).join('') + '<defs><marker id="arr" markerWidth="8" markerHeight="8" refX="8" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6" fill="var(--accent)"/></marker></defs>';
    state.canvas.cards.forEach(card => {
      const el = document.createElement('div');
      el.className = 'card'; el.style.left = card.x + 'px'; el.style.top = card.y + 'px';
      const note = card.type === 'file' ? noteByPath(card.file) : null;
      el.style.width = (card.w || 260) + 'px'; el.style.minHeight = (card.h || 110) + 'px';
      if (card.type === 'group') el.classList.add('group-card');
      if (card.type === 'link') el.classList.add('link-card');
      el.innerHTML = card.type === 'file'
        ? `<h4>📄 ${C.esc(C.titleOf(card.file))}</h4><div class="small">${C.esc(note ? C.extractiveSummary(note.content, 1).slice(0, 160) : 'Missing note')}</div>`
        : card.type === 'group' ? `<h4>▦ ${C.esc(card.label || card.text || 'Group')}</h4>`
        : card.type === 'link' ? `<h4>🌐 ${C.esc(card.text || card.url)}</h4><div class="small">${C.esc(card.url || '')}</div>`
        : card.type === 'media' ? `<h4>🖼 Media</h4><div class="small">${C.esc(card.text || '')}</div>` +
            (/^https?:.*\.(png|jpe?g|gif|webp)/i.test(card.url || '') ? `<img src="${C.esc(card.url)}" style="max-width:100%;border-radius:8px">` : '')
        : `<div>${C.esc(card.text)}</div>`;
      el.title = 'Drag to move · double-click to open/edit · right-click to delete';
      el.addEventListener('dblclick', () => {
        if (card.type === 'file') openNote(card.file);
        else if (card.type === 'link' && card.url) window.open(card.url, '_blank', 'noopener');
        else { const t = prompt('Card text:', card.text || card.label || ''); if (t != null) { card.text = t; card.label = t; renderCanvas(); save(); } }
      });
      el.addEventListener('contextmenu', ev => {
        ev.preventDefault();
        if (confirm('Delete this card?')) {
          state.canvas.cards = state.canvas.cards.filter(c => c.id !== card.id);
          state.canvas.edges = state.canvas.edges.filter(e => e.from !== card.id && e.to !== card.id);
          renderCanvas(); save();
        }
      });
      el.addEventListener('pointerdown', ev => {
        if (connectFrom !== null) {
          if (connectFrom === card.id) { connectFrom = null; toast('Connect cancelled'); return; }
          if (connectFrom === 'pick') { connectFrom = card.id; toast('Now click the target card'); return; }
          state.canvas.edges.push({ id: 'e' + Date.now(), from: connectFrom, to: card.id, label: '' });
          connectFrom = null; renderCanvas(); save(); toast('Connected 🔗');
          return;
        }
        const startX = ev.clientX - card.x, startY = ev.clientY - card.y;
        const move = mv => { card.x = mv.clientX - startX; card.y = mv.clientY - startY; el.style.left = card.x + 'px'; el.style.top = card.y + 'px'; };
        const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); card.w = el.offsetWidth; card.h = el.offsetHeight; renderCanvas(); save(); };
        addEventListener('pointermove', move); addEventListener('pointerup', up);
      });
      board.appendChild(el);
    });
  }
  const newCardId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* ---------- bases / tasks / calendar ---------- */
  let lastBaseRows = [];
  function runBase() {
    const formulaRaw = $('baseFormula') ? $('baseFormula').value.trim() : '';
    const formulas = {};
    if (formulaRaw.includes('=')) {
      const parts = formulaRaw.split(/=(.+)/);
      formulas[parts[0].trim()] = parts[1].trim();
    }
    lastBaseRows = C.baseQuery(state.notes, index, {
      where: $('baseWhere').value.trim(), tag: $('baseTag').value.trim(),
      sort: $('baseSort').value || null, formulas
    });
    const summaryField = $('baseSummary') ? $('baseSummary').value.trim() : '';
    const view = $('baseView') ? $('baseView').value : 'table';
    const groupKey = $('baseGroup') ? $('baseGroup').value.trim() : '';
    if (view !== 'table') {
      const renderCards = rows => '<div class="base-cards">' + rows.map(r => {
        const note = noteByPath(r.path);
        const cover = note ? C.coverOf(note) : '';
        return `<div class="base-card" data-open="${C.esc(r.path)}">` +
          (view === 'gallery' && /^https?:|^data:image/.test(cover) ? `<img src="${C.esc(cover)}" alt="">` : '') +
          `<strong>${C.esc(r.title)}</strong><div class="muted small">${C.esc(r.folder || '')} · ${C.esc(r.status || '')} · ⭐ ${C.esc(r.rating ?? '')}</div>` +
          `<div class="small">${C.esc(note ? C.extractiveSummary(note.content, 1).slice(0, 140) : '')}</div></div>`;
      }).join('') + '</div>';
      $('baseOut').innerHTML = `<p class="muted small">${lastBaseRows.length} notes · ${view} view</p>` +
        (groupKey ? C.groupRows(lastBaseRows, groupKey).map(g => `<h3>${C.esc(g.name)} (${g.count})</h3>` + renderCards(g.items)).join('')
                  : renderCards(lastBaseRows));
      return;
    }
    const cols = ['title', 'folder', 'status', 'rating', 'date', 'tags', 'words', 'links', 'backlinks',
      ...Object.keys(formulas)];
    const summary = summaryField ? C.baseSummaries(lastBaseRows, summaryField) : null;
    $('baseOut').innerHTML = `<p class="muted small">${lastBaseRows.length} notes` +
      (summary && summary.sum !== undefined
        ? ` · ${C.esc(summaryField)} sum ${summary.sum} · avg ${summary.avg} · min ${summary.min} · max ${summary.max}` : '') +
      `</p><table class="base"><thead><tr>` +
      cols.map(c => `<th>${c}</th>`).join('') + '</tr></thead><tbody>' +
      lastBaseRows.map(r => '<tr>' + cols.map(c => c === 'title'
        ? `<td><a href="#" class="wikilink" data-open="${C.esc(r.path)}">${C.esc(r.title)}</a></td>`
        : `<td>${C.esc(r[c] == null ? '' : r[c])}</td>`).join('') + '</tr>').join('') +
      '</tbody></table>';
  }
  function allTasks() {
    return state.notes.flatMap(n => C.extractTasks(n.content, n.path))
      .sort((a, b) => (a.done - b.done) || String(a.due || '9999').localeCompare(String(b.due || '9999')));
  }
  function renderTasks() {
    const y = calCursor.getFullYear(), m = calCursor.getMonth();
    $('calLabel').textContent = calCursor.toLocaleString('en', { month: 'long', year: 'numeric' });
    const first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate();
    const tasks = allTasks();
    const dueByDay = {};
    tasks.filter(t => !t.done && t.due).forEach(t => { (dueByDay[t.due] = dueByDay[t.due] || []).push(t); });
    let html = '';
    for (let i = 0; i < (first.getDay() + 6) % 7; i++) html += '<div></div>';
    const todayIso = new Date().toISOString().slice(0, 10);
    for (let d = 1; d <= days; d++) {
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const hasDaily = !!noteByPath('Daily/' + iso + '.md');
      html += `<div class="cal-day${iso === todayIso ? ' today' : ''}" data-day="${iso}"><strong>${d}</strong>` +
        (hasDaily ? ' <span class="dot">●</span>' : '') +
        (dueByDay[iso] ? `<div class="small">✅ ${dueByDay[iso].length} due</div>` : '') + '</div>';
    }
    $('calendar').innerHTML = html;
    $('taskList').innerHTML = '<h3>All tasks</h3>' + tasks.map(t =>
      `<div class="task-row${t.done ? ' done' : ''}"><input type="checkbox" data-task="${C.esc(t.path)}|${t.line}"${t.done ? ' checked' : ''}>
       <span>${C.esc(t.text)}<br><span class="muted small">${C.esc(C.titleOf(t.path))}${t.due ? ' · 📅 ' + t.due : ''} · ${t.priority}</span></span></div>`).join('')
      || '<p class="muted">No tasks. Add <code>- [ ] something</code> to any note.</p>';
  }
  function toggleTask(path, line) {
    const n = noteByPath(path); if (!n) return;
    const lines = n.content.split('\n');
    if (/\[ \]/.test(lines[line]) && C.extractRecurrence(lines[line])) {
      const done = C.completeTaskLine(lines[line], new Date().toISOString().slice(0, 10));
      lines.splice(line, 1, ...done.lines);
      toast('Recurring task done — next due ' + done.nextDue);
    } else {
      lines[line] = lines[line].replace(/\[( |x|X)\]/, (m, c) => c === ' ' ? '[x]' : '[ ]');
    }
    n.content = lines.join('\n');
    renderAll(); renderTasks();
  }

  /* ---------- import / export / attachments ---------- */
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function exportVault() {
    const files = state.notes.map(n => ({ path: n.path, content: n.content }));
    if (state.canvas.cards.length) files.push({ path: 'Canvas board.canvas', content: C.canvasToJson(state.canvas.cards, state.canvas.edges) });
    Object.entries(state.attachments).forEach(([name, dataUrl]) => {
      const b64 = String(dataUrl).split(',')[1] || '';
      const bin = atob(b64); const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      files.push({ path: 'Attachments/' + name, content: bytes });
    });
    download('graphnote-vault.zip', new Blob([C.zipWrite(files)], { type: 'application/zip' }));
    toast('Vault ZIP exported — opens in Obsidian / any Markdown tool');
  }
  async function inflateEntry(entry) {
    if (entry.method === 0) return entry.data;
    if (entry.method === 8 && 'DecompressionStream' in window) {
      const stream = new Blob([entry.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    throw new Error('Unsupported ZIP compression for ' + entry.path);
  }
  async function importFiles(fileList) {
    let added = 0;
    for (const file of fileList) {
      if (/\.zip$/i.test(file.name)) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        for (const entry of C.zipList(bytes)) {
          if (entry.path.endsWith('/') || entry.path.includes('.obsidian/') || entry.path.includes('__MACOSX')) continue;
          const data = await inflateEntry(entry);
          if (/\.(md|markdown|txt)$/i.test(entry.path)) {
            const text = new TextDecoder().decode(data);
            const existing = noteByPath(entry.path);
            if (existing) existing.content = text; else state.notes.push({ path: entry.path, content: text });
            added++;
          } else if (/\.canvas$/i.test(entry.path)) {
            state.canvas = C.canvasFromJson(new TextDecoder().decode(data));
          } else if (/\.(png|jpe?g|gif|webp|svg|pdf|mp3|wav|ogg|m4a|flac|mp4|webm)$/i.test(entry.path)) {
            const mime = entry.path.endsWith('.pdf') ? 'application/pdf' : 'image/' + entry.path.split('.').pop().replace('jpg', 'jpeg');
            let bin = ''; data.forEach(b => bin += String.fromCharCode(b));
            state.attachments[entry.path.split('/').pop()] = 'data:' + mime + ';base64,' + btoa(bin);
          }
        }
      } else if (/\.canvas$/i.test(file.name)) {
        state.canvas = C.canvasFromJson(await file.text());
      } else if (/\.(html|htm)$/i.test(file.name)) {
        const path = file.name.replace(/\.(html|htm)$/i, '.md');
        const content = C.htmlToMarkdown(await file.text());
        const existing = noteByPath(path);
        if (existing) existing.content = content; else state.notes.push({ path, content });
        added++;
      } else if (/\.csv$/i.test(file.name)) {
        const path = file.name.replace(/\.csv$/i, '.md');
        const content = '# ' + C.titleOf(path) + '\n\n' + C.csvToMarkdownTable(await file.text());
        const existing = noteByPath(path);
        if (existing) existing.content = content; else state.notes.push({ path, content });
        added++;
      } else if (/\.json$/i.test(file.name)) {
        const path = file.name.replace(/\.json$/i, '.md');
        let content;
        try {
          const data = JSON.parse(await file.text());
          content = '# ' + C.titleOf(path) + '\n\n```json\n' + JSON.stringify(data, null, 2) + '\n```\n';
        } catch (err) { content = await file.text(); }
        const existing = noteByPath(path);
        if (existing) existing.content = content; else state.notes.push({ path, content });
        added++;
      } else if (/\.base$/i.test(file.name)) {
        const parsed = C.parseBaseFile(await file.text());
        if (parsed.filters) $('baseWhere').value = parsed.filters;
        const first = Object.entries(parsed.formulas)[0];
        if (first) $('baseFormula').value = first[0] + ' = ' + first[1];
        showView('Bases');
      } else {
        const text = await file.text();
        const path = file.name.endsWith('.md') ? file.name : file.name + '.md';
        const existing = noteByPath(path);
        if (existing) existing.content = text; else state.notes.push({ path, content: text });
        added++;
      }
    }
    if (!noteByPath(state.current)) state.current = state.notes[0].path;
    renderAll();
    toast('Imported ' + added + ' notes');
  }
  function attachFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      state.attachments[file.name] = reader.result;
      const n = currentNote();
      if (file.type.startsWith('image/')) n.content += `\n\n![${file.name}](${reader.result})\n`;
      else if (file.type.startsWith('audio/')) n.content += `\n\n![[${file.name}]]\n`;
      else if (file.type === 'application/pdf') n.content += '\n\n' + C.pdfAnnotationNote(file.name, 1, '');
      else n.content += `\n\n📎 [${file.name}] — attached, stored in Attachments/ on export.\n`;
      renderAll();
      toast('Attached ' + file.name);
      if (file.type.startsWith('audio/')) $('preview').innerHTML += `<audio controls src="${reader.result}" style="width:100%"></audio>`;
      if (file.type === 'application/pdf') {
        $('preview').innerHTML += `<iframe src="${reader.result}" style="width:100%;height:480px;border:1px solid var(--border);border-radius:8px"></iframe>`;
      }
    };
    reader.readAsDataURL(file);
  }

  /* ---------- AI ---------- */
  function aiLocal() {
    const n = currentNote(); if (!n) return;
    const related = C.relatedNotes(state.notes, index, n.path, 8);
    $('aiOut').innerHTML = `<h3>Local summary — ${C.esc(C.titleOf(n.path))}</h3><p>${C.esc(C.extractiveSummary(n.content, 3))}</p>` +
      '<h3>Related notes</h3>' + (related.map(r =>
        `<div class="link-item" data-open="${C.esc(r.path)}">✨ ${C.esc(r.title)} <span class="muted small">score ${r.score} ${r.sharedTags.map(t => '#' + t).join(' ')}</span></div>`).join('') || '<p class="muted">None yet.</p>');
  }
  function aiSuggestLinks() {
    const n = currentNote(); if (!n) return;
    const body = index.parsed.get(n.path).body;
    const linked = new Set(index.links.get(n.path) || []);
    const suggestions = state.notes.filter(x => x.path !== n.path && !linked.has(x.path) &&
      body.toLowerCase().includes(C.titleOf(x.path).toLowerCase()))
      .map(x => C.titleOf(x.path));
    $('aiOut').innerHTML = '<h3>Suggested wikilinks (mentioned but not linked)</h3>' +
      (suggestions.length ? suggestions.map(t =>
        `<div class="link-item" data-addlink="${C.esc(t)}">＋ Link [[${C.esc(t)}]]</div>`).join('')
        : '<p class="muted">No unlinked mentions found. Related notes may still inspire links.</p>');
  }
  async function aiRemote() {
    const n = currentNote(); if (!n) return;
    const endpoint = $('aiEndpoint').value.trim(), model = $('aiModel').value.trim() || 'openrouter/free';
    const key = $('aiKey').value;
    if (!endpoint) { toast('Add a free endpoint first (or use Local)'); return; }
    $('aiStatus').textContent = 'Asking…';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) },
        body: JSON.stringify({
          model, messages: [
            { role: 'system', content: 'You summarise a personal note and suggest wikilinks to related topics. Be concise. Never invent facts not in the note.' },
            { role: 'user', content: 'Note title: ' + C.titleOf(n.path) + '\n\n' + n.content.slice(0, 8000) }
          ]
        })
      });
      const data = await res.json();
      const text = data.choices && data.choices[0] && data.choices[0].message.content;
      $('aiOut').innerHTML = '<h3>AI answer</h3><p>' + C.esc(text || JSON.stringify(data).slice(0, 600)).replace(/\n/g, '<br>') + '</p>';
      $('aiStatus').textContent = 'Done. Key was used from memory only.';
    } catch (e) {
      $('aiStatus').textContent = 'Failed: ' + e.message + ' — local mode still works.';
    } finally { $('aiKey').value = ''; }
  }

  /* ---------- extensions (safe declarative) ---------- */
  function extensionsDialog() {
    const example = JSON.stringify({
      id: 'my-extension', name: 'My Extension',
      commands: [{ title: 'Insert meeting template', action: 'insert-template', template: '## Meeting {{date}}\n- [ ] Follow up\n' }]
    }, null, 2);
    const raw = prompt('Paste a declarative extension manifest (JSON). Allowed actions: insert-template, open-note, daily-note, graph, search. Arbitrary code is refused.\n\nInstalled: ' +
      (state.plugins.map(p => p.name).join(', ') || 'none'), example);
    if (!raw) return;
    let manifest;
    try { manifest = JSON.parse(raw); } catch (e) { toast('Invalid JSON'); return; }
    const check = C.validatePlugin(manifest);
    if (!check.ok) { toast('Refused: ' + check.errors.join('; ')); return; }
    state.plugins = state.plugins.filter(p => p.id !== manifest.id).concat(manifest);
    save(); toast('Extension installed: ' + manifest.name + ' (commands run from Help → Extensions)');
    runExtension(manifest);
  }
  function runExtension(manifest) {
    (manifest.commands || []).forEach(cmd => {
      if (cmd.action === 'insert-template') {
        const n = currentNote();
        n.content += '\n' + C.applyTemplate(cmd.template || '', { title: C.titleOf(n.path) });
        renderAll();
      } else if (cmd.action === 'daily-note') dailyNote();
      else if (cmd.action === 'graph') showView('Graph');
      else if (cmd.action === 'open-note' && cmd.note) openNote(cmd.note);
      else if (cmd.action === 'search') { $('searchBox').value = cmd.query || ''; runSearch(); }
    });
  }
  // Developer API for trusted local scripts (console / your own page code).
  window.GraphNote = {
    version: '2.0.0',
    listNotes: () => state.notes.map(n => n.path),
    getNote: p => (noteByPath(p) || {}).content,
    createNote, openNote,
    search: q => C.search(state.notes, index, searchInv, q, 20),
    graph: () => ({ nodes: index.nodes, edges: index.edges }),
    registerExtension: manifest => {
      const check = C.validatePlugin(manifest);
      if (!check.ok) throw new Error(check.errors.join('; '));
      state.plugins.push(manifest); save(); return manifest.id;
    }
  };


  /* ---------- v2: live preview / split pane ---------- */
  function renderLive() {
    const n = currentNote(); const el = $('livePreview');
    if (!n || !el) return;
    const blocks = C.livePreviewBlocks(n.content, liveLine, t => index.resolve(t));
    el.innerHTML = blocks.map(b => b.active
      ? `<div class="live-block active" data-live="${b.start}"><div class="live-raw">${C.esc(b.text)}</div></div>`
      : `<div class="live-block" data-live="${b.start}">${b.html}</div>`).join('') ||
      '<p class="muted">Live preview: the block you edit shows raw Markdown, everything else renders.</p>';
    el.querySelectorAll('[data-live]').forEach(d => d.onclick = () => {
      liveLine = Number(d.dataset.live); renderLive();
      const lines = $('editor').value.split('\n');
      const pos = lines.slice(0, liveLine).join('\n').length + (liveLine ? 1 : 0);
      $('editor').focus(); $('editor').setSelectionRange(pos, pos);
    });
  }
  function renderPane2() {
    const sel = $('pane2Sel'), pane = $('pane2');
    if (!sel || !pane) return;
    sel.innerHTML = state.notes.map(n => `<option value="${C.esc(n.path)}">${C.esc(C.titleOf(n.path))}</option>`).join('');
    if (state.pane2) sel.value = state.pane2;
    const note = noteByPath(state.pane2);
    pane.innerHTML = note ? `<h2>${C.esc(C.titleOf(note.path))}</h2>` + C.markdownToHtml(note.content, t => index.resolve(t))
      : '<p class="muted">Pick a note for the second pane.</p>';
  }

  /* ---------- v2: history / publish / clipper ---------- */
  function renderHistory() {
    const out = $('historyOut');
    if (!state.snapshots.length) { out.innerHTML = '<p class="muted">No snapshots yet. Take one before a big edit or import.</p>'; return; }
    out.innerHTML = state.snapshots.slice().reverse().map(snap => {
      const d = C.snapshotDiff(snap, state.notes);
      return `<div class="snap-row"><strong>${C.esc(snap.label)}</strong><span class="muted small">${C.esc(snap.at)} · ${snap.notes.length} notes</span>
        <span class="small">+${d.added.length} added · −${d.removed.length} removed · ${d.changed.length} changed since</span>
        <button data-snap-diff="${snap.id}">Diff current note</button>
        <button data-snap-restore="${snap.id}">Restore</button>
        <button data-snap-del="${snap.id}">Delete</button></div><div id="diff-${snap.id}"></div>`;
    }).join('');
    out.querySelectorAll('[data-snap-restore]').forEach(b => b.onclick = () => {
      const snap = state.snapshots.find(x => x.id === b.dataset.snapRestore);
      if (!snap || !confirm('Restore this snapshot? Current vault will be replaced.')) return;
      state.notes = snap.notes.map(n => ({ ...n }));
      state.current = state.notes[0].path; state.open = [state.current];
      renderAll(); renderHistory(); toast('Snapshot restored');
    });
    out.querySelectorAll('[data-snap-del]').forEach(b => b.onclick = () => {
      state.snapshots = state.snapshots.filter(x => x.id !== b.dataset.snapDel);
      save(); renderHistory();
    });
    out.querySelectorAll('[data-snap-diff]').forEach(b => b.onclick = () => {
      const snap = state.snapshots.find(x => x.id === b.dataset.snapDiff);
      const before = (snap.notes.find(n => n.path === state.current) || {}).content || '';
      const after = (currentNote() || {}).content || '';
      $('diff-' + snap.id).innerHTML = '<pre>' + C.diffLines(before, after)
        .filter(d => d.type !== 'same')
        .map(d => `<span class="diff-${d.type}">${d.type === 'add' ? '+' : '−'} ${C.esc(d.text)}</span>`).join('\n') + '</pre>';
    });
  }
  function renderPublish() {
    $('clipperLink').href = C.bookmarkletCode(location.href.split('#')[0]);
    $('publishOut').innerHTML = `<p class="muted small">${state.notes.length} notes will be published as one standalone HTML file with navigation. Wikilinks resolve inside the vault; unresolved links stay visible.</p>`;
  }
  function importClip(clip) {
    const note = C.clipToNote(clip);
    const existing = noteByPath(note.path);
    if (existing) existing.content = note.content; else state.notes.push(note);
    openNote(note.path);
    toast('Clipped into ' + note.path);
  }

  /* ---------- wiring ---------- */
  document.addEventListener('click', e => {
    const open = e.target.closest('[data-open]');
    const close = e.target.closest('[data-close]');
    const create = e.target.closest('[data-create]');
    const tag = e.target.closest('[data-tag]');
    const addlink = e.target.closest('[data-addlink]');
    const day = e.target.closest('[data-day]');
    if (close) {
      state.open = state.open.filter(p => p !== close.dataset.close);
      if (state.current === close.dataset.close) state.current = state.open[0] || state.current;
      renderAll(); return;
    }
    if (open) { e.preventDefault(); $('quickSwitcher').classList.add('hidden'); openNote(open.dataset.open); return; }
    if (create) { $('quickSwitcher').classList.add('hidden'); createNote(create.dataset.create); return; }
    if (tag) { $('searchBox').value = '#' + tag.dataset.tag; runSearch(); return; }
    if (addlink) {
      const n = currentNote();
      n.content = n.content.replace(new RegExp('(?<!\\[\\[)' + addlink.dataset.addlink.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
        '[[' + addlink.dataset.addlink + ']]');
      renderAll(); toast('Linked [[' + addlink.dataset.addlink + ']]'); return;
    }
    if (day) dailyNote(new Date(day.dataset.day + 'T12:00:00'));
  });
  $('editor').addEventListener('input', () => {
    const n = currentNote(); if (!n) return;
    n.content = $('editor').value;
    rebuild(); renderTree(); renderNote(); save();
  });
  $('editor').addEventListener('keydown', e => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.target, s = el.selectionStart;
      el.setRangeText('  ', s, el.selectionEnd, 'end');
      el.dispatchEvent(new Event('input'));
    }
  });
  $('noteTitle').addEventListener('change', () => {
    const n = currentNote();
    if (n && $('noteTitle').value.trim() && $('noteTitle').value.trim() !== C.titleOf(n.path)) {
      $('noteTitle').value = C.titleOf(n.path); renameCurrent();
    }
  });
  $('searchBox').addEventListener('input', runSearch);
  $('btnNewNote').onclick = () => newNoteDialog();
  $('btnNewFolder').onclick = () => {
    const f = prompt('Folder name:', 'Projects');
    if (f) newNoteDialog(f.trim());
  };
  $('btnTemplate').onclick = insertTemplate;
  $('btnDaily').onclick = () => dailyNote();
  $('btnQuick').onclick = quickSwitcher;
  $('btnGraph').onclick = () => showView('Graph');
  $('btnCanvas').onclick = () => showView('Canvas');
  $('btnBases').onclick = () => showView('Bases');
  $('btnTasks').onclick = () => showView('Tasks');
  $('btnAI').onclick = () => showView('AI');
  $('btnRename').onclick = renameCurrent;
  $('btnDelete').onclick = deleteCurrent;
  const setMode = m => {
    mode = m;
    $('editorWrap').className = m === 'edit' ? 'edit-only' : m === 'read' ? 'read-only' : m === 'live' ? 'live-only' : '';
    $('preview').classList.toggle('hidden', m === 'live');
    $('livePreview').classList.toggle('hidden', m !== 'live');
    ['Edit', 'Split', 'Read', 'Live'].forEach(x => { const b = $('btnMode' + x); if (b) b.classList.toggle('on', x.toLowerCase() === m); });
    if (m === 'live') renderLive();
  };
  $('btnModeEdit').onclick = () => setMode('edit');
  $('btnModeSplit').onclick = () => setMode('split');
  $('btnModeRead').onclick = () => setMode('read');
  $('themeSel').onchange = () => { state.theme = $('themeSel').value; document.body.dataset.theme = state.theme; save(); };
  $('btnImport').onclick = () => $('importFile').click();
  $('importFile').onchange = e => importFiles([...e.target.files]).catch(err => toast('Import failed: ' + err.message));
  $('btnExport').onclick = exportVault;
  $('btnAttach').onclick = () => $('attachFile').click();
  $('attachFile').onchange = e => { if (e.target.files[0]) attachFile(e.target.files[0]); };
  $('btnPlugins').onclick = extensionsDialog;
  $('btnHelp').onclick = () => { $('helpModal').classList.remove('hidden'); };
  $('btnHelpClose').onclick = () => $('helpModal').classList.add('hidden');
  $('helpBody').innerHTML = `<table class="base">
    <tr><td><strong>Ctrl/Cmd+K</strong></td><td>Quick switcher — open or create a note</td></tr>
    <tr><td><strong>Ctrl/Cmd+N</strong></td><td>New note</td></tr>
    <tr><td><strong>Ctrl/Cmd+D</strong></td><td>Daily note</td></tr>
    <tr><td><strong>Ctrl/Cmd+G</strong></td><td>Graph view</td></tr>
    <tr><td><strong>Ctrl/Cmd+E</strong></td><td>Cycle edit / split / read</td></tr>
    <tr><td><strong>Ctrl/Cmd+S</strong></td><td>Save (already automatic) + export reminder</td></tr>
    <tr><td><strong>Esc</strong></td><td>Close dialogs / back to editor</td></tr></table>
    <p><strong>Syntax:</strong> <code>[[Wikilink]]</code> · <code>[[Note|alias]]</code> · <code>![[Embed]]</code> · <code>#tag</code> ·
    <code>- [ ] task 📅 2026-12-20</code> · <code>&gt; [!tip] callout</code> · <code>==highlight==</code> · YAML frontmatter for Bases.</p>
    <p><strong>Extensions installed:</strong> <span id="helpPlugins"></span></p>
    <p class="muted">GraphNote Studio is original open-source software (MIT), not affiliated with Obsidian. Formats are open Markdown so your vault is portable.</p>`;
  $('quickInput').addEventListener('input', e => renderQuick(e.target.value.trim()));
  $('quickInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const first = $('quickList').querySelector('[data-open],[data-create],[data-command],[data-slash]');
      if (first) first.click();
    }
  });
  document.querySelectorAll('input[name="graphScope"]').forEach(r => r.onchange = startGraph);
  $('graphDepth').onchange = startGraph;
  $('graphFilter').addEventListener('input', startGraph);
  $('graphOrphans').onchange = startGraph;
  const gc = $('graphCanvas');
  gc.addEventListener('pointerdown', e => {
    const p = graphPointer(e);
    const hit = graphSim.nodes.find(n => Math.hypot(n.x - p.x, n.y - p.y) < n.r + 6);
    graphSim.drag = hit || 'pan';
    graphSim.last = { x: e.clientX, y: e.clientY, moved: false };
  });
  gc.addEventListener('pointermove', e => {
    if (!graphSim) return;
    const p = graphPointer(e);
    graphSim.hover = graphSim.nodes.find(n => Math.hypot(n.x - p.x, n.y - p.y) < n.r + 6) || null;
    if (!graphSim.drag) return;
    if (Math.abs(e.clientX - graphSim.last.x) + Math.abs(e.clientY - graphSim.last.y) > 3) graphSim.last.moved = true;
    if (graphSim.drag === 'pan') {
      graphSim.panX += e.clientX - graphSim.last.x;
      graphSim.panY += e.clientY - graphSim.last.y;
    } else { graphSim.drag.x = p.x; graphSim.drag.y = p.y; }
    graphSim.last.x = e.clientX; graphSim.last.y = e.clientY;
  });
  gc.addEventListener('pointerup', () => {
    if (graphSim && graphSim.drag && graphSim.drag !== 'pan' && !graphSim.last.moved) openNote(graphSim.drag.id);
    if (graphSim) graphSim.drag = null;
  });
  gc.addEventListener('wheel', e => {
    e.preventDefault();
    graphSim.zoom = Math.min(3, Math.max(0.25, graphSim.zoom * (e.deltaY < 0 ? 1.1 : 0.9)));
  }, { passive: false });
  $('btnCardNote').onclick = () => {
    const name = prompt('Note for the card:', C.titleOf(state.current));
    const hit = name && index.resolve(name);
    if (!hit) { toast('Note not found'); return; }
    state.canvas.cards.push({ id: newCardId(), type: 'file', file: hit.path, x: 40 + Math.random() * 200, y: 40 + Math.random() * 160, w: 260, h: 160 });
    renderCanvas(); save();
  };
  $('btnCardText').onclick = () => {
    const text = prompt('Card text:', 'Idea…');
    if (text == null) return;
    state.canvas.cards.push({ id: newCardId(), type: 'text', text, x: 60 + Math.random() * 200, y: 60 + Math.random() * 160, w: 260, h: 160 });
    renderCanvas(); save();
  };
  $('btnCardConnect').onclick = () => { connectFrom = 'pick'; toast('Click the source card, then the target card'); };
  $('btnCanvasExport').onclick = () =>
    download('Canvas board.canvas', new Blob([C.canvasToJson(state.canvas.cards, state.canvas.edges)], { type: 'application/json' }));
  $('btnCanvasImport').onclick = () => $('canvasFile').click();
  $('canvasFile').onchange = async e => {
    if (!e.target.files[0]) return;
    state.canvas = C.canvasFromJson(await e.target.files[0].text());
    renderCanvas(); save(); toast('Canvas imported');
  };
  $('btnBaseRun').onclick = runBase;
  $('btnBaseCsv').onclick = () => {
    const cols = ['title', 'path', 'folder', 'status', 'rating', 'date', 'tags', 'words', 'links', 'backlinks'];
    const csv = [cols.join(',')].concat(lastBaseRows.map(r =>
      cols.map(c => '"' + String(r[c] == null ? '' : r[c]).replace(/"/g, '""') + '"').join(','))).join('\n');
    download('base.csv', new Blob([csv], { type: 'text/csv' }));
  };
  $('btnCalPrev').onclick = () => { calCursor.setMonth(calCursor.getMonth() - 1); renderTasks(); };
  $('btnCalNext').onclick = () => { calCursor.setMonth(calCursor.getMonth() + 1); renderTasks(); };
  $('taskList').addEventListener('change', e => {
    if (e.target.dataset.task) {
      const [path, line] = e.target.dataset.task.split('|');
      toggleTask(path, Number(line));
    }
  });
  $('btnAiLocal').onclick = aiLocal;
  $('btnAiLink').onclick = aiSuggestLinks;
  $('btnAiRemote').onclick = aiRemote;

  document.addEventListener('keydown', e => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); quickSwitcher(); }
    else if (mod && e.key.toLowerCase() === 'n') { e.preventDefault(); newNoteDialog(); }
    else if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); dailyNote(); }
    else if (mod && e.key.toLowerCase() === 'g') { e.preventDefault(); showView('Graph'); }
    else if (mod && e.key.toLowerCase() === 'e') {
      e.preventDefault();
      setMode(mode === 'edit' ? 'split' : mode === 'split' ? 'read' : 'edit');
    } else if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault(); save(); toast('Saved locally ✓ Export a ZIP for backup');
    } else if (e.key === 'Escape') {
      $('quickSwitcher').classList.add('hidden');
      $('helpModal').classList.add('hidden');
      showEditor();
    }
  });
  $('quickSwitcher').addEventListener('click', e => { if (e.target === $('quickSwitcher')) $('quickSwitcher').classList.add('hidden'); });


  /* ---------- v2 wiring ---------- */
  $('btnModeLive').onclick = () => setMode('live');
  $('editor').addEventListener('keyup', () => {
    liveLine = $('editor').value.slice(0, $('editor').selectionStart).split('\n').length - 1;
    if (mode === 'live') renderLive();
  });
  $('editor').addEventListener('click', () => {
    liveLine = $('editor').value.slice(0, $('editor').selectionStart).split('\n').length - 1;
    if (mode === 'live') renderLive();
  });
  $('btnSplitPane').onclick = () => {
    const on = $('pane2').classList.toggle('hidden') === false;
    $('pane2Sel').classList.toggle('hidden', !on);
    $('editorWrap').classList.toggle('split-pane', on);
    if (on && !state.pane2) state.pane2 = state.notes.find(n => n.path !== state.current)?.path || state.current;
    renderPane2(); save();
  };
  $('pane2Sel').onchange = () => { state.pane2 = $('pane2Sel').value; renderPane2(); save(); };
  $('btnHistory').onclick = () => showView('History');
  $('btnPublish').onclick = () => showView('Publish');
  $('btnClipper').onclick = () => showView('Publish');
  $('btnSnapshot').onclick = () => {
    const label = prompt('Snapshot label:', 'Before edit ' + new Date().toLocaleString());
    if (label == null) return;
    state.snapshots.push(C.makeSnapshot(state.notes, label));
    if (state.snapshots.length > 30) state.snapshots.shift();
    save(); renderHistory(); toast('Snapshot saved 📸');
  };
  $('btnPublishHtml').onclick = () => {
    download('graphnote-published.html', new Blob([C.publishHtml(state.notes, index, 'My GraphNote vault')], { type: 'text/html' }));
    toast('Published HTML downloaded — host it anywhere free');
  };
  $('btnClipPaste').onclick = () => {
    const raw = prompt('Paste clip JSON {title,url,text} or plain text to clip:');
    if (!raw) return;
    try { importClip(JSON.parse(raw)); }
    catch (e) { importClip({ title: 'Pasted clip ' + new Date().toISOString().slice(0, 10), url: '', text: raw }); }
  };
  if (location.hash.startsWith('#clip=')) {
    try { importClip(JSON.parse(decodeURIComponent(location.hash.slice(6)))); history.replaceState(null, '', location.pathname); }
    catch (e) { /* ignore malformed clip */ }
  }
  $('graphGroupBy').onchange = startGraph;
  $('graphGroupPick').onchange = startGraph;
  $('graphMax').onchange = startGraph;
  $('baseView').onchange = runBase;
  $('baseGroup').addEventListener('input', runBase);
  $('btnCardGroup').onclick = () => {
    const label = prompt('Group label:', 'Group');
    if (label == null) return;
    state.canvas.cards.push({ id: newCardId(), type: 'group', label, text: label, x: 30, y: 30, w: 520, h: 340 });
    renderCanvas(); save();
  };
  $('btnCardLink').onclick = () => {
    const url = prompt('Link URL (https://…):');
    if (!url || !/^https?:\/\//.test(url)) { toast('Valid https URL needed'); return; }
    state.canvas.cards.push({ id: newCardId(), type: 'link', url, text: url, x: 80, y: 80, w: 280, h: 120 });
    renderCanvas(); save();
  };
  $('btnCardMedia').onclick = () => {
    const url = prompt('Media URL (image https://… or attachment name):');
    if (!url) return;
    state.canvas.cards.push({ id: newCardId(), type: 'media', url, text: url, x: 100, y: 100, w: 300, h: 220 });
    renderCanvas(); save();
  };
  const canvasZoom = f => {
    state.canvasZoom = Math.min(2.5, Math.max(0.3, (state.canvasZoom || 1) * f));
    $('canvasBoard').style.transform = 'scale(' + state.canvasZoom + ')';
    save();
  };
  $('btnCanvasZoomIn').onclick = () => canvasZoom(1.15);
  $('btnCanvasZoomOut').onclick = () => canvasZoom(0.87);
  // settings / custom CSS / built-in plugins / tools
  const applyCss = () => { $('userCss').textContent = C.sanitizeCss(state.customCss || ''); };
  $('btnSettings').onclick = () => {
    $('settingsModal').classList.remove('hidden');
    $('customCss').value = state.customCss || '';
    renderCoreToggles();
    $('builtinPlugins').innerHTML = C.BUILTIN_PLUGINS.map(pl =>
      `<span class="tag-chip" title="Built-in, always on">🧩 ${C.esc(pl.name)}</span>`).join('');
  };
  $('btnSettingsClose').onclick = () => $('settingsModal').classList.add('hidden');
  $('btnCssApply').onclick = () => { state.customCss = $('customCss').value; applyCss(); save(); toast('Custom CSS applied'); };
  $('btnCssClear').onclick = () => { state.customCss = ''; $('customCss').value = ''; applyCss(); save(); };
  $('btnRandom').onclick = () => {
    const n = state.notes[Math.floor(Math.random() * state.notes.length)];
    $('settingsModal').classList.add('hidden'); openNote(n.path);
  };
  let pomoTimer = null;
  $('btnPomodoro').onclick = () => {
    let secs = 25 * 60;
    clearInterval(pomoTimer);
    const tick = () => {
      $('settingsOut').innerHTML = `<h3>🍅 ${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}</h3>`;
      if (secs-- <= 0) { clearInterval(pomoTimer); toast('🍅 Pomodoro done — take a break'); }
    };
    tick(); pomoTimer = setInterval(tick, 1000);
  };
  $('btnKanban').onclick = () => {
    const k = C.kanbanFromTasks(allTasks());
    const col = (title, items) => `<div><h3>${title} (${items.length})</h3>` +
      items.map(t => `<div class="task-row"><span>${C.esc(t.text)}<br><span class="muted small">${C.esc(C.titleOf(t.path))}${t.due ? ' · ' + t.due : ''}</span></span></div>`).join('') + '</div>';
    $('settingsOut').innerHTML = '<div class="kanban">' + col('To do', k.todo) + col('Scheduled', k.scheduled) + col('Done', k.done) + '</div>';
  };
  $('btnFlash').onclick = () => {
    const cards = state.notes.flatMap(n => C.flashcardsFromNote(n.content));
    if (!cards.length) { $('settingsOut').innerHTML = '<p class="muted">No flashcards. Write <code>Question :: Answer</code> in any note.</p>'; return; }
    let i = 0, flipped = false;
    const show = () => {
      $('settingsOut').innerHTML = `<div class="flash" id="flashCard">${C.esc(flipped ? cards[i].back : cards[i].front)}<div class="muted small">${i + 1}/${cards.length} · click to flip · double-click next</div></div>`;
      $('flashCard').onclick = () => { flipped = !flipped; show(); };
      $('flashCard').ondblclick = () => { i = (i + 1) % cards.length; flipped = false; show(); };
    };
    show();
  };
  $('btnWordCount').onclick = () => {
    const s2 = C.vaultStats(state.notes, index);
    $('settingsOut').innerHTML = `<p>${s2.notes} notes · ${s2.words.toLocaleString()} words · ${s2.links} links · ${s2.tags} tags · ${s2.tasksOpen} open tasks · ${s2.orphans} orphans</p>`;
  };
  // mobile nav + sidebar + graph pinch
  $('btnSidebar').onclick = () => document.body.classList.toggle('show-sidebar');
  document.querySelectorAll('[data-mnav]').forEach(b => b.onclick = () => {
    const v = b.dataset.mnav;
    document.body.classList.remove('show-sidebar');
    if (v === 'notes') document.body.classList.add('show-sidebar');
    else if (v === 'editor') showEditor();
    else if (v === 'graph') showView('Graph');
    else if (v === 'daily') dailyNote();
    else if (v === 'tasks') showView('Tasks');
  });
  let pinchDist = 0;
  gc.addEventListener('touchmove', e => {
    if (e.touches.length === 2 && graphSim) {
      e.preventDefault();
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      if (pinchDist) graphSim.zoom = Math.min(3, Math.max(0.25, graphSim.zoom * d / pinchDist));
      pinchDist = d;
    }
  }, { passive: false });
  gc.addEventListener('touchend', () => { pinchDist = 0; });
  applyCss();

  /* ---------- v3 wiring: core-plugin parity ---------- */
  state.bookmarks = state.bookmarks || [];
  state.workspaces = state.workspaces || [];
  state.coreOff = state.coreOff || [];
  state.recovery = state.recovery || { on: true, mins: 5 };
  const panel = (title, html) => {
    $('panelTitle').textContent = title;
    $('panelBody').innerHTML = html;
    $('panelModal').classList.remove('hidden');
  };
  $('btnPanelClose').onclick = () => $('panelModal').classList.add('hidden');

  function renderBookmarks() {
    $('bookmarkList').innerHTML = state.bookmarks.length ? state.bookmarks.map((b, i) =>
      `<div class="bookmark-item" data-bookmark="${i}">${b.type === 'search' ? '🔍' : '📄'} ${C.esc(b.title)}</div>`).join('')
      : '<span class="muted small">Star a note or bookmark a search.</span>';
    $('bookmarkList').querySelectorAll('[data-bookmark]').forEach(el => el.onclick = () => {
      const b = state.bookmarks[Number(el.dataset.bookmark)];
      if (b.type === 'search') { $('searchBox').value = b.target; runSearch(); }
      else if (noteByPath(b.target)) openNote(b.target);
    });
  }
  $('btnBookmark').onclick = () => {
    state.bookmarks = C.toggleBookmark(state.bookmarks, { type: 'note', target: state.current, title: C.titleOf(state.current) });
    renderBookmarks(); save(); toast('Bookmarks updated ⭐');
  };
  $('btnBookmarkSearch').onclick = () => {
    const q = $('searchBox').value.trim();
    if (!q) { toast('Type a search first'); return; }
    state.bookmarks = C.toggleBookmark(state.bookmarks, { type: 'search', target: q, title: q });
    renderBookmarks(); save();
  };

  const runCommand = id => {
    $('quickSwitcher').classList.add('hidden');
    $('settingsModal').classList.add('hidden');
    const map = {
      'new-note': () => newNoteDialog(), 'daily-note': () => dailyNote(),
      'unique-note': () => createNote(C.uniqueNotePath(state.notes.map(n => n.path)), '# Unique note\n\n'),
      'graph': () => showView('Graph'), 'canvas': () => showView('Canvas'),
      'bases': () => showView('Bases'), 'tasks': () => showView('Tasks'),
      'search': () => { showEditor(); $('searchBox').focus(); },
      'quick-switcher': quickSwitcher, 'template': insertTemplate,
      'bookmark': () => $('btnBookmark').click(), 'slides': startSlides,
      'merge-note': mergeCurrent, 'split-note': splitCurrent,
      'record-audio': toggleRecord, 'web-viewer': webViewer, 'workspaces': workspacesPanel,
      'history': () => showView('History'), 'publish': () => showView('Publish'),
      'export': exportVault, 'import': () => $('importFile').click(),
      'random-note': () => openNote(state.notes[Math.floor(Math.random() * state.notes.length)].path),
      'find-replace': () => { showEditor(); $('findBar').classList.remove('hidden'); $('findInput').focus(); },
      'properties': propertiesPanel, 'footnotes': footnotesPanel, 'tags': tagsPanel,
      'rename-tag': renameTagPanel, 'maps': mapsPanel,
      'settings': () => $('btnSettings').click(), 'help': () => $('helpModal').classList.remove('hidden')
    };
    if (map[id]) map[id]();
  };
  let paletteMode = 'notes';
  function commandPalette() {
    paletteMode = 'commands';
    $('quickSwitcher').classList.remove('hidden');
    $('quickInput').value = ''; $('quickInput').placeholder = 'Type a command…';
    renderCommands(''); $('quickInput').focus();
  }
  function renderCommands(q) {
    $('quickList').innerHTML = C.filterCommands(q).map((c, i) =>
      `<div class="hit${i === 0 ? ' sel' : ''}" data-command="${c.id}">⌘ ${C.esc(c.title)}</div>`).join('')
      || '<p class="muted small">No command matches.</p>';
    $('quickList').querySelectorAll('[data-command]').forEach(el =>
      el.onclick = () => { paletteMode = 'notes'; $('quickInput').placeholder = 'Open note…'; runCommand(el.dataset.command); });
  }
  $('btnCommands').onclick = commandPalette;

  function mergeCurrent() {
    const n = currentNote(); if (!n) return;
    const name = prompt('Merge “' + C.titleOf(n.path) + '” into which note? (current note is then deleted)');
    const target = name && index.resolve(name);
    if (!target || target.path === n.path) { toast('Target note not found'); return; }
    target.content = C.mergeNotes(target.content, n.content);
    state.notes = state.notes.filter(x => x.path !== n.path);
    state.open = state.open.filter(p => p !== n.path);
    openNote(target.path); toast('Merged into ' + target.path);
  }
  function splitCurrent() {
    const n = currentNote(); if (!n) return;
    const headings = C.extractHeadings(n.content).slice(1);
    if (!headings.length) { toast('Add a second heading to split there'); return; }
    const pick = prompt('Split at heading:\n' + headings.map(h => '- ' + h.text).join('\n'), headings[0].text);
    const parts = pick && C.splitNote(n.content, pick);
    if (!parts) { toast('Heading not found'); return; }
    n.content = parts.head;
    createNote(parts.title, parts.tail);
    toast('Split into “' + parts.title + '”');
  }
  $('btnUnique').onclick = () => { $('settingsModal').classList.add('hidden'); runCommand('unique-note'); };
  $('btnMerge').onclick = () => { $('settingsModal').classList.add('hidden'); mergeCurrent(); };
  $('btnSplitNote').onclick = () => { $('settingsModal').classList.add('hidden'); splitCurrent(); };
  $('btnFind').onclick = () => { $('settingsModal').classList.add('hidden'); runCommand('find-replace'); };

  let slideAt = 0, slideList = [];
  function startSlides() {
    const n = currentNote(); if (!n) return;
    slideList = C.slidesFromNote(n.content); slideAt = 0;
    $('slidesOverlay').classList.remove('hidden'); showSlide();
  }
  function showSlide() {
    const s2 = slideList[slideAt];
    $('slideBody').innerHTML = s2 ? C.markdownToHtml(s2.markdown, t => index.resolve(t)) : '';
    $('slideCount').textContent = (slideAt + 1) + ' / ' + slideList.length;
  }
  $('btnSlides').onclick = startSlides;
  $('btnSlideNext').onclick = () => { slideAt = Math.min(slideList.length - 1, slideAt + 1); showSlide(); };
  $('btnSlidePrev').onclick = () => { slideAt = Math.max(0, slideAt - 1); showSlide(); };
  $('btnSlideClose').onclick = () => $('slidesOverlay').classList.add('hidden');

  let recorder = null, recordChunks = [];
  async function toggleRecord() {
    if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { toast('Audio recording not supported in this browser'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recorder = new MediaRecorder(stream); recordChunks = [];
      recorder.ondataavailable = e => recordChunks.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(recordChunks, { type: recorder.mimeType || 'audio/webm' });
        const name = 'recording-' + Date.now() + '.webm';
        const reader = new FileReader();
        reader.onload = () => {
          state.attachments[name] = reader.result;
          const n = currentNote();
          n.content += '\n![[' + name + ']]\n';
          renderAll(); toast('Recording attached 🎙');
        };
        reader.readAsDataURL(blob);
        $('btnRecord').textContent = '🎙 Record';
      };
      recorder.start();
      $('btnRecord').textContent = '⏹ Stop';
      toast('Recording… press Stop to attach');
    } catch (e) { toast('Microphone permission denied'); }
  }
  $('btnRecord').onclick = toggleRecord;

  function webViewer() {
    const url = prompt('Web viewer URL (https://…). Some sites block embedding — then it opens in a new tab instead.');
    if (!url || !/^https:\/\//.test(url)) { if (url) toast('Valid https URL needed'); return; }
    panel('🌍 Web viewer', `<p><a href="${C.esc(url)}" target="_blank" rel="noopener noreferrer">Open in new tab</a> · ` +
      `<button id="btnClipWeb">✂️ Clip this page into a note</button></p>` +
      `<iframe src="${C.esc(url)}" sandbox="allow-scripts allow-same-origin" style="width:100%;height:60vh;border:1px solid var(--border,#444);border-radius:10px"></iframe>` +
      '<p class="muted small">If the frame stays blank, the site forbids embedding. Use the clipper bookmarklet instead.</p>');
    const clipBtn = $('btnClipWeb');
    if (clipBtn) clipBtn.onclick = () => {
      $('panelModal').classList.add('hidden');
      importClip({ title: url.replace(/^https:\/\//, '').slice(0, 60), url, text: 'Clipped link: ' + url });
    };
  }
  $('btnWeb').onclick = webViewer;

  function workspacesPanel() {
    $('settingsModal').classList.add('hidden');
    panel('🗂 Workspaces', '<div class="row"><input id="wsName" placeholder="Workspace name">' +
      '<button id="btnWsSave">Save current layout</button></div><div id="wsList">' +
      (state.workspaces.length ? state.workspaces.map((w, i) =>
        `<div class="task-row"><span><strong>${C.esc(w.name)}</strong> <span class="muted small">${w.open.length} tabs · ${C.esc(w.theme)}</span></span>` +
        `<button data-ws-load="${i}">Load</button><button data-ws-del="${i}">Delete</button></div>`).join('')
        : '<p class="muted">No workspaces yet. Save your tabs + theme as one.</p>') + '</div>');
    $('btnWsSave').onclick = () => {
      const name = $('wsName').value.trim() || 'Workspace ' + (state.workspaces.length + 1);
      state.workspaces.push(C.makeWorkspace(name, state)); save(); workspacesPanel(); toast('Workspace saved');
    };
    $('panelBody').querySelectorAll('[data-ws-load]').forEach(b => b.onclick = () => {
      const w = state.workspaces[Number(b.dataset.wsLoad)];
      state.open = w.open.filter(p => noteByPath(p));
      state.current = noteByPath(w.current) ? w.current : state.open[0] || state.current;
      state.theme = w.theme; document.body.dataset.theme = w.theme; $('themeSel').value = w.theme;
      $('panelModal').classList.add('hidden'); showEditor(); renderAll();
    });
    $('panelBody').querySelectorAll('[data-ws-del]').forEach(b => b.onclick = () => {
      state.workspaces.splice(Number(b.dataset.wsDel), 1); save(); workspacesPanel();
    });
  }
  $('btnWorkspaces').onclick = workspacesPanel;

  function propertiesPanel() {
    $('settingsModal').classList.add('hidden');
    const rows = C.propertiesView(state.notes, index);
    panel('🧬 Properties view', rows.length
      ? '<table class="base"><thead><tr><th>Property</th><th>Type</th><th>Notes</th><th>Values</th></tr></thead><tbody>' +
        rows.map(r => `<tr><td>${C.esc(r.name)}${r.inconsistent ? ' ⚠️ mixed types' : ''}</td><td>${r.type}</td><td>${r.count}</td><td>${C.esc(r.values.slice(0, 6).join(', '))}</td></tr>`).join('') +
        '</tbody></table>'
      : '<p class="muted">No properties yet. Add YAML frontmatter to a note.</p>');
  }
  $('btnPropertiesView').onclick = propertiesPanel;
  function footnotesPanel() {
    const n = currentNote();
    const fns = n ? C.extractFootnotes(n.content) : [];
    panel('📝 Footnotes', fns.length
      ? fns.map(f => `<p><strong>[${C.esc(f.id)}]</strong> ${C.esc(f.text)}</p>`).join('')
      : '<p class="muted">No footnotes in this note. Write <code>text[^1]</code> and <code>[^1]: source</code>.</p>');
  }
  function tagsPanel() {
    $('settingsModal').classList.add('hidden');
    const tree = C.tagTree(index);
    const render = (node, depth) => Object.entries(node).sort().map(([name, v]) =>
      `<div style="padding-left:${depth * 1.2}em"><span class="tag-chip" data-tag="${C.esc(name)}">#${C.esc(name)} ${v.count}</span></div>` +
      render(v.children, depth + 1)).join('');
    panel('🏷 Tags view', Object.keys(tree).length ? render(tree, 0) : '<p class="muted">No tags yet.</p>');
  }
  $('btnTagsView').onclick = tagsPanel;
  function renameTagPanel() {
    $('settingsModal').classList.add('hidden');
    const oldTag = prompt('Tag to rename (without #):');
    if (!oldTag) return;
    const newTag = prompt('New tag name (without #):');
    if (!newTag) return;
    let changed = 0;
    state.notes.forEach(n => {
      const next = C.renameTag(n.content, oldTag, newTag);
      if (next !== n.content) { n.content = next; changed++; }
    });
    renderAll(); toast('Tag renamed in ' + changed + ' notes');
  }
  $('btnRenameTag').onclick = renameTagPanel;
  function mapsPanel() {
    $('settingsModal').classList.add('hidden');
    const pts = C.mapPoints(state.notes, index);
    if (!pts.length) {
      panel('🗺 Map view', '<p class="muted">Add <code>lat:</code> and <code>lng:</code> properties to notes and they appear here as a map scatter. No tiles are downloaded, so it works offline.</p>');
      return;
    }
    const lats = pts.map(p => p.lat), lngs = pts.map(p => p.lng);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    const X = v => 40 + (maxLng === minLng ? 0.5 : (v - minLng) / (maxLng - minLng)) * 720;
    const Y = v => 420 - (maxLat === minLat ? 0.5 : (v - minLat) / (maxLat - minLat)) * 380;
    panel('🗺 Map view', `<svg viewBox="0 0 800 460" width="100%" style="background:var(--panel2,#0003);border-radius:12px">` +
      pts.map(p => `<g class="map-dot" data-open="${C.esc(p.path)}"><circle cx="${X(p.lng)}" cy="${Y(p.lat)}" r="8" fill="var(--accent)"/><text x="${X(p.lng) + 12}" y="${Y(p.lat) + 4}" fill="currentColor">${C.esc(p.title)}</text></g>`).join('') +
      '</svg><p class="muted small">Offline scatter from lat/lng properties. Click a point to open its note.</p>');
  }
  $('btnMaps').onclick = mapsPanel;

  // find & replace
  $('btnFindClose').onclick = () => $('findBar').classList.add('hidden');
  $('btnFindReplace').onclick = () => {
    const n = currentNote(); if (!n) return;
    const r = C.findReplace(n.content, $('findInput').value, $('replaceInput').value,
      { regex: $('findRegex').checked });
    if (r.error) { $('findCount').textContent = 'Bad regex: ' + r.error; return; }
    n.content = r.content; $('editor').value = n.content;
    $('findCount').textContent = r.count + ' replaced';
    renderAll();
  };

  // slash commands: type / at line start in the editor
  $('editor').addEventListener('keydown', e => {
    if (e.key !== '/') return;
    const el = e.target, before = el.value.slice(0, el.selectionStart);
    if (!/(^|\n)\s*$/.test(before)) return;
    e.preventDefault();
    paletteMode = 'slash';
    $('quickSwitcher').classList.remove('hidden');
    $('quickInput').value = ''; $('quickInput').placeholder = 'Slash command…';
    renderSlash(''); $('quickInput').focus();
  });
  function renderSlash(q) {
    $('quickList').innerHTML = C.SLASH_COMMANDS.filter(c => !q || c.id.includes(q.toLowerCase()))
      .map((c, i) => `<div class="hit${i === 0 ? ' sel' : ''}" data-slash="${c.id}">/ ${c.id}</div>`).join('');
    $('quickList').querySelectorAll('[data-slash]').forEach(el => el.onclick = () => {
      const cmd = C.SLASH_COMMANDS.find(c => c.id === el.dataset.slash);
      const ed = $('editor');
      ed.setRangeText(cmd.insert, ed.selectionStart, ed.selectionEnd, 'end');
      $('quickSwitcher').classList.add('hidden'); paletteMode = 'notes';
      $('quickInput').placeholder = 'Open note…';
      ed.focus(); ed.dispatchEvent(new Event('input'));
    });
  }
  $('quickInput').addEventListener('input', () => {
    if (paletteMode === 'commands') renderCommands($('quickInput').value.trim());
    else if (paletteMode === 'slash') renderSlash($('quickInput').value.trim());
  });

  // page preview on wikilink hover
  document.addEventListener('mouseover', e => {
    const link = e.target.closest && e.target.closest('.wikilink[data-note]');
    const box = $('pagePreview');
    if (!link || state.coreOff.includes('page-preview')) { box.classList.add('hidden'); return; }
    const hit = noteByPath(link.dataset.note);
    if (!hit) { box.classList.add('hidden'); return; }
    box.innerHTML = '<strong>' + C.esc(C.titleOf(hit.path)) + '</strong><div class="small">' +
      C.esc(C.extractiveSummary(hit.content, 2).slice(0, 300)) + '</div>';
    box.style.left = Math.min(innerWidth - 360, e.clientX + 14) + 'px';
    box.style.top = Math.min(innerHeight - 200, e.clientY + 14) + 'px';
    box.classList.remove('hidden');
  });
  document.addEventListener('mouseout', e => {
    if (e.target.closest && e.target.closest('.wikilink')) $('pagePreview').classList.add('hidden');
  });

  // core plugin toggles + file recovery auto-snapshots
  const CORE_BUTTONS = { graph: 'btnGraph', canvas: 'btnCanvas', bases: 'btnBases',
    'daily-notes': 'btnDaily', bookmarks: 'btnBookmark', slides: 'btnSlides',
    'audio-recorder': 'btnRecord', 'web-viewer': 'btnWeb', 'command-palette': 'btnCommands',
    'quick-switcher': 'btnQuick', publish: 'btnPublish', 'file-recovery': 'btnHistory' };
  function applyCoreToggles() {
    Object.entries(CORE_BUTTONS).forEach(([id, btn]) => {
      if ($(btn)) $(btn).style.display = state.coreOff.includes(id) ? 'none' : '';
    });
  }
  function renderCoreToggles() {
    $('corePlugins').innerHTML = C.CORE_PLUGINS.map(id =>
      `<span class="tag-chip core-toggle${state.coreOff.includes(id) ? ' off' : ''}" data-core="${id}">${id}</span>`).join('');
    $('corePlugins').querySelectorAll('[data-core]').forEach(el => el.onclick = () => {
      const id = el.dataset.core;
      state.coreOff = state.coreOff.includes(id)
        ? state.coreOff.filter(x => x !== id) : [...state.coreOff, id];
      renderCoreToggles(); applyCoreToggles(); save();
    });
    $('recoveryToggle').checked = state.recovery.on !== false;
    $('recoveryMins').value = state.recovery.mins || 5;
  }
  $('recoveryToggle').onchange = () => { state.recovery.on = $('recoveryToggle').checked; save(); };
  $('recoveryMins').onchange = () => { state.recovery.mins = Math.max(1, Number($('recoveryMins').value) || 5); save(); };
  let lastRecoveryHash = '';
  setInterval(() => {
    if (state.recovery.on === false || state.coreOff.includes('file-recovery')) return;
    const hash = state.notes.map(n => n.path + ':' + n.content.length).join('|');
    if (hash === lastRecoveryHash) return;
    const last = state.snapshots[state.snapshots.length - 1];
    const mins = state.recovery.mins || 5;
    if (last && Date.now() - new Date(last.at).getTime() < mins * 60000) return;
    lastRecoveryHash = hash;
    state.snapshots.push(C.makeSnapshot(state.notes, 'Auto recovery ' + new Date().toLocaleString()));
    if (state.snapshots.length > 30) state.snapshots.shift();
    save();
  }, 60000);

  // bases formulas / summaries / .base files
  $('btnBaseExport').onclick = () => {
    const formula = $('baseFormula').value.trim();
    const lines = ['filters:', '  - ' + ($('baseWhere').value.trim() || 'status = active')];
    if (formula.includes('=')) {
      const [k, expr] = formula.split(/=(.+)/);
      lines.push('formulas:', '  ' + k.trim() + ': ' + expr.trim());
    }
    lines.push('views:', '  - type: ' + $('baseView').value);
    download('view.base', new Blob([lines.join('\n') + '\n'], { type: 'text/yaml' }));
  };
  $('btnBaseImport').onclick = () => $('baseFile').click();
  $('baseFile').onchange = async e => {
    if (!e.target.files[0]) return;
    const parsed = C.parseBaseFile(await e.target.files[0].text());
    if (parsed.filters) $('baseWhere').value = parsed.filters;
    const first = Object.entries(parsed.formulas)[0];
    if (first) $('baseFormula').value = first[0] + ' = ' + first[1];
    if (parsed.views[0]) $('baseView').value = parsed.views[0].type;
    runBase(); toast('.base imported');
  };

  document.addEventListener('keydown', e => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'p') { e.preventDefault(); commandPalette(); }
    else if (mod && e.shiftKey && e.key.toLowerCase() === 'b') { e.preventDefault(); $('btnBookmark').click(); }
    else if (mod && e.key.toLowerCase() === 'h') { e.preventDefault(); runCommand('find-replace'); }
    else if (!$('slidesOverlay').classList.contains('hidden')) {
      if (e.key === 'ArrowRight' || e.key === ' ') $('btnSlideNext').click();
      if (e.key === 'ArrowLeft') $('btnSlidePrev').click();
      if (e.key === 'Escape') $('slidesOverlay').classList.add('hidden');
    }
  });
  renderBookmarks();
  applyCoreToggles();

  /* ---------- boot ---------- */
  document.body.dataset.theme = state.theme || 'dark';
  $('themeSel').value = state.theme || 'dark';
  if (!noteByPath(state.current)) state.current = state.notes[0].path;
  setMode('split');
  renderAll();
  const hp = $('helpPlugins');
  if (hp) hp.textContent = state.plugins.map(p => p.name).join(', ') || 'none';
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
