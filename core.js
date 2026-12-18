/* GraphNote Studio core — pure, dependency-free, testable in Node and browser.
   Original implementation. Not affiliated with Obsidian; Markdown/wikilink
   compatibility only, so vaults move freely between tools. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.GraphNoteCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const slugify = s => String(s || 'untitled').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'untitled';

  const titleOf = path => String(path || '').split('/').pop().replace(/\.(md|markdown|txt)$/i, '');
  const folderOf = path => { const p = String(path || '').split('/'); p.pop(); return p.join('/'); };
  const normKey = s => String(s || '').trim().toLowerCase().replace(/\.md$/i, '');

  /* ---------- frontmatter / properties ---------- */
  function parseScalar(v) {
    v = String(v).trim();
    if (/^\[.*\]$/.test(v)) return v.slice(1, -1).split(',').map(x => parseScalar(x)).filter(x => x !== '');
    if (/^(true|false)$/i.test(v)) return /^true$/i.test(v);
    if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
    return v.replace(/^["']|["']$/g, '');
  }
  function parseFrontmatter(text) {
    const src = String(text || '');
    if (!src.startsWith('---')) return { props: {}, body: src };
    const end = src.indexOf('\n---', 3);
    if (end < 0) return { props: {}, body: src };
    const raw = src.slice(3, end).trim();
    const props = {};
    let listKey = null;
    for (const line of raw.split('\n')) {
      const item = line.match(/^\s*-\s+(.*)$/);
      if (item && listKey) { props[listKey].push(parseScalar(item[1])); continue; }
      const kv = line.match(/^([\w][\w -]*):\s*(.*)$/);
      if (!kv) continue;
      const key = kv[1].trim();
      if (kv[2].trim() === '') { props[key] = []; listKey = key; }
      else { props[key] = parseScalar(kv[2]); listKey = null; }
    }
    for (const k of Object.keys(props)) if (Array.isArray(props[k]) && props[k].length === 0) props[k] = '';
    return { props, body: src.slice(end + 4).replace(/^\r?\n/, '') };
  }
  function stringifyProps(props) {
    const keys = Object.keys(props || {});
    if (!keys.length) return '';
    const lines = keys.map(k => {
      const v = props[k];
      return k + ': ' + (Array.isArray(v) ? '[' + v.join(', ') + ']' : String(v));
    });
    return '---\n' + lines.join('\n') + '\n---\n\n';
  }

  /* ---------- extraction ---------- */
  function extractWikilinks(text) {
    const out = [];
    const re = /(!)?\[\[([^\]|#]+)(?:#([^\]|]+))?(?:\|([^\]]+))?\]\]/g;
    let m;
    while ((m = re.exec(String(text || '')))) {
      out.push({ embed: !!m[1], target: m[2].trim(), heading: (m[3] || '').trim(), alias: (m[4] || '').trim() });
    }
    return out;
  }
  function extractTags(text, props) {
    const tags = new Set();
    const body = String(text || '').replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' ');
    const re = /(?:^|\s)#([\p{L}\p{N}_][\p{L}\p{N}_/-]*)/gu;
    let m;
    while ((m = re.exec(body))) tags.add(m[1].toLowerCase());
    const pt = props && (props.tags || props.tag);
    if (pt) (Array.isArray(pt) ? pt : String(pt).split(',')).forEach(t => {
      const v = String(t).trim().replace(/^#/, '').toLowerCase(); if (v) tags.add(v);
    });
    return [...tags].sort();
  }
  function extractHeadings(text) {
    const out = [];
    String(text || '').split('\n').forEach((line, i) => {
      const m = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
      if (m) out.push({ level: m[1].length, text: m[2].trim(), line: i });
    });
    return out;
  }
  function extractTasks(text, path) {
    const out = [];
    String(text || '').split('\n').forEach((line, i) => {
      const m = line.match(/^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/);
      if (!m) return;
      const due = (m[2].match(/(?:📅|due:?)\s*(\d{4}-\d{2}-\d{2})/i) || [])[1] || '';
      const prio = /🔺|⏫|high/i.test(m[2]) ? 'high' : /🔽|low/i.test(m[2]) ? 'low' : 'normal';
      out.push({ path: path || '', line: i, done: /x/i.test(m[1]), text: m[2].trim(), due, priority: prio });
    });
    return out;
  }
  function wordCount(text) {
    return (String(text || '').replace(/[#>*`\-|\[\]()]/g, ' ').match(/\S+/g) || []).length;
  }

  /* ---------- index / graph ---------- */
  function buildIndex(notes) {
    const byPath = new Map(), byTitle = new Map(), byAlias = new Map();
    const parsed = new Map();
    for (const n of notes) {
      byPath.set(normKey(n.path), n);
      const t = normKey(titleOf(n.path));
      if (!byTitle.has(t)) byTitle.set(t, []);
      byTitle.get(t).push(n);
      const { props, body } = parseFrontmatter(n.content);
      parsed.set(n.path, { props, body });
      const aliases = props.aliases || props.alias;
      if (aliases) (Array.isArray(aliases) ? aliases : [aliases]).forEach(a => byAlias.set(normKey(a), n));
    }
    const resolve = target => {
      const k = normKey(target);
      if (byPath.has(k)) return byPath.get(k);
      if (byAlias.has(k)) return byAlias.get(k);
      const cands = byTitle.get(k.split('/').pop());
      return cands && cands.length ? cands[0] : null;
    };
    const links = new Map(), backlinks = new Map(), unresolved = new Map(), tags = new Map(), tagsByPath = new Map();
    const edges = [], edgeSeen = new Set();
    for (const n of notes) {
      const { props, body } = parsed.get(n.path);
      const outs = [], missing = [];
      for (const wl of extractWikilinks(body)) {
        const hit = resolve(wl.target);
        if (hit) {
          if (hit.path !== n.path && !outs.includes(hit.path)) outs.push(hit.path);
          const ek = n.path + '→' + hit.path;
          if (hit.path !== n.path && !edgeSeen.has(ek)) { edgeSeen.add(ek); edges.push({ source: n.path, target: hit.path }); }
        } else if (!missing.includes(wl.target)) missing.push(wl.target);
      }
      links.set(n.path, outs);
      unresolved.set(n.path, missing);
      outs.forEach(t => {
        if (!backlinks.has(t)) backlinks.set(t, []);
        backlinks.get(t).push(n.path);
      });
      const noteTags = extractTags(body, props); tagsByPath.set(n.path, noteTags); noteTags.forEach(t => {
        if (!tags.has(t)) tags.set(t, []);
        tags.get(t).push(n.path);
      });
    }
    const degree = new Map(notes.map(n => [n.path, 0]));
    edges.forEach(e => { degree.set(e.source, degree.get(e.source) + 1); degree.set(e.target, degree.get(e.target) + 1); });
    const nodes = notes.map(n => ({
      id: n.path, label: titleOf(n.path), folder: folderOf(n.path),
      degree: degree.get(n.path) || 0,
      tags: tagsByPath.get(n.path) || []
    }));
    const orphans = nodes.filter(n => n.degree === 0).map(n => n.id);
    return { byPath, byTitle, parsed, resolve, links, backlinks, unresolved, tags, tagsByPath, nodes, edges, orphans };
  }

  function localGraph(index, centerPath, depth) {
    depth = Math.max(1, depth || 1);
    const keep = new Set([centerPath]);
    let frontier = [centerPath];
    const adj = new Map();
    index.edges.forEach(e => {
      if (!adj.has(e.source)) adj.set(e.source, []);
      if (!adj.has(e.target)) adj.set(e.target, []);
      adj.get(e.source).push(e.target); adj.get(e.target).push(e.source);
    });
    for (let d = 0; d < depth; d++) {
      const next = [];
      frontier.forEach(p => (adj.get(p) || []).forEach(q => { if (!keep.has(q)) { keep.add(q); next.push(q); } }));
      frontier = next;
    }
    return {
      nodes: index.nodes.filter(n => keep.has(n.id)),
      edges: index.edges.filter(e => keep.has(e.source) && keep.has(e.target))
    };
  }

  /* ---------- search (inverted index, big-vault friendly) ---------- */
  function tokenize(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z0-9]+/).filter(w => w.length > 1);
  }
  function buildSearchIndex(notes, index) {
    const inv = new Map();
    for (const n of notes) {
      const body = index && index.parsed.has(n.path) ? index.parsed.get(n.path).body : n.content;
      const seen = new Set(tokenize(titleOf(n.path) + ' ' + body));
      seen.forEach(w => { if (!inv.has(w)) inv.set(w, new Set()); inv.get(w).add(n.path); });
    }
    return inv;
  }
  function search(notes, index, inv, query, limit) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    limit = limit || 50;
    const tagQ = q.startsWith('#') ? q.slice(1) : null;
    const words = tokenize(q);
    let candidates = null;
    if (inv && words.length) {
      for (const w of words) {
        const hits = new Set();
        if (inv.has(w)) inv.get(w).forEach(p => hits.add(p));
        else for (const [term, set] of inv) if (term.startsWith(w)) set.forEach(p => hits.add(p));
        candidates = candidates === null ? hits : new Set([...candidates].filter(p => hits.has(p)));
        if (!candidates.size) break;
      }
    }
    const results = [];
    for (const n of notes) {
      if (candidates && !candidates.has(n.path) && !titleOf(n.path).toLowerCase().includes(q)) continue;
      const parsed = index.parsed.get(n.path) || { props: {}, body: n.content };
      const tags = extractTags(parsed.body, parsed.props);
      if (tagQ && !tags.some(t => t === tagQ || t.startsWith(tagQ + '/'))) continue;
      let score = 0;
      const title = titleOf(n.path).toLowerCase();
      if (title === q) score += 100; else if (title.startsWith(q)) score += 60; else if (title.includes(q)) score += 40;
      if (tags.includes(tagQ || q)) score += 30;
      const bodyLow = parsed.body.toLowerCase();
      words.forEach(w => { let i = bodyLow.indexOf(w), c = 0; while (i >= 0 && c < 5) { c++; i = bodyLow.indexOf(w, i + w.length); } score += c * 2; });
      if (bodyLow.includes(q)) score += 10;
      if (score > 0 || tagQ) {
        const at = bodyLow.indexOf(words[0] || q);
        const snippet = at >= 0 ? parsed.body.slice(Math.max(0, at - 40), at + 90).replace(/\s+/g, ' ') : '';
        results.push({ path: n.path, title: titleOf(n.path), score, snippet, tags });
      }
    }
    return results.sort((a, b) => b.score - a.score).slice(0, limit);
  }

  /* ---------- markdown renderer (safe, original) ---------- */
  function inline(s, resolve) {
    let out = esc(s);
    out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, src) =>
      /^https?:|^data:image\//.test(src) ? `<img alt="${alt}" src="${src}" loading="lazy">` : m);
    out = out.replace(/!\[{2}([^\]|]+)(?:\|([^\]]+))?\]{2}/g, (m, t, a) =>
      `<span class="embed" data-embed="${esc(t.trim())}">⧉ ${esc((a || t).trim())}</span>`);
    out = out.replace(/\[{2}([^\]|#]+)(?:#([^\]|]+))?(?:\|([^\]]+))?\]{2}/g, (m, t, h, a) => {
      const hit = resolve ? resolve(t.trim()) : null;
      return `<a href="#" class="wikilink${hit ? '' : ' missing'}" data-note="${esc(hit ? hit.path : t.trim())}">${esc((a || t).trim())}</a>`;
    });
    out = out.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    out = out.replace(/\[\^([^\]]+)\]/g, '<sup class="footnote-ref" data-footnote="$1">[$1]</sup>');
    out = out.replace(/\$([^$\n]+)\$/g, (m, tex) => '<span class="math">' + texToHtml(tex) + '</span>');
    out = out.replace(/\^([\w-]+)\s*$/, '<span class="block-ref" id="block-$1" title="Block reference ^$1">^$1</span>');
    out = out.replace(/==([^=]+)==/g, '<mark>$1</mark>');
    out = out.replace(/(^|\s)#([\p{L}\p{N}_][\p{L}\p{N}_/-]*)/gu, '$1<span class="tag">#$2</span>');
    return out;
  }
  function markdownToHtml(text, resolve) {
    let { body } = parseFrontmatter(text);
    body = body.replace(/%%[\s\S]*?%%/g, '');
    const footnotes = extractFootnotes(body);
    body = body.replace(/^\[\^[^\]]+\]:.*$/gm, '');
    const lines = String(body).split('\n');
    const html = [];
    let i = 0, inList = null, inCode = false, codeBuf = [], codeLang = '', inTable = false;
    const closeList = () => { if (inList) { html.push(inList === 'ul' ? '</ul>' : '</ol>'); inList = null; } };
    const closeTable = () => { if (inTable) { html.push('</tbody></table>'); inTable = false; } };
    while (i < lines.length) {
      const line = lines[i];
      const fence = line.match(/^```(\w*)\s*$/);
      if (fence) {
        if (inCode) {
          const code = codeBuf.join('\n');
          if (codeLang === 'mermaid') html.push('<div class="mermaid">' + renderMermaid(code) + '</div>');
          else if (codeLang === 'math') html.push('<div class="math-block">' + texToHtml(code) + '</div>');
          else html.push('<pre class="code" data-lang="' + esc(codeLang) + '"><code>' + highlightCode(code, codeLang) + '</code></pre>');
          codeBuf = []; inCode = false; codeLang = '';
        } else { closeList(); closeTable(); inCode = true; codeLang = fence[1] || ''; }
        i++; continue;
      }
      if (/^\$\$/.test(line.trim())) {
        closeList(); closeTable();
        const buf = [line.trim().replace(/^\$\$/, '').replace(/\$\$$/, '')]; i++;
        while (i < lines.length && !/\$\$/.test(lines[i])) { buf.push(lines[i]); i++; }
        if (i < lines.length) { buf.push(lines[i].replace(/\$\$.*$/, '')); i++; }
        html.push('<div class="math-block">' + texToHtml(buf.join(' ')) + '</div>');
        continue;
      }
      if (inCode) { codeBuf.push(line); i++; continue; }
      const callout = line.match(/^>\s*\[!(\w+)\]([+-])?\s*(.*)$/);
      if (callout) {
        closeList(); closeTable();
        const buf = [];
        i++;
        while (i < lines.length && /^>/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, '')); i++; }
        html.push(`<div class="callout callout-${esc(callout[1].toLowerCase())}"><strong>${esc(callout[3] || callout[1])}</strong>` +
          buf.map(b => '<p>' + inline(b, resolve) + '</p>').join('') + '</div>');
        continue;
      }
      const h = line.match(/^(#{1,6})\s+(.+)$/);
      if (h) { closeList(); closeTable(); html.push(`<h${h[1].length} id="${slugify(h[2])}">${inline(h[2], resolve)}</h${h[1].length}>`); i++; continue; }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { closeList(); closeTable(); html.push('<hr>'); i++; continue; }
      if (/^\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
        closeList();
        const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
        html.push('<table><thead><tr>' + cells(line).map(c => '<th>' + inline(c, resolve) + '</th>').join('') + '</tr></thead><tbody>');
        inTable = true; i += 2; continue;
      }
      if (inTable && /^\|.*\|\s*$/.test(line)) {
        const cells = line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
        html.push('<tr>' + cells.map(c => '<td>' + inline(c, resolve) + '</td>').join('') + '</tr>'); i++; continue;
      }
      closeTable();
      const task = line.match(/^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/);
      if (task) {
        if (inList !== 'ul') { closeList(); html.push('<ul class="tasks">'); inList = 'ul'; }
        html.push(`<li><input type="checkbox" disabled${/x/i.test(task[1]) ? ' checked' : ''}> ${inline(task[2], resolve)}</li>`);
        i++; continue;
      }
      const ul = line.match(/^(\s*)[-*+]\s+(.*)$/);
      if (ul) {
        if (inList !== 'ul') { closeList(); html.push('<ul>'); inList = 'ul'; }
        const depth = Math.min(5, Math.floor(ul[1].replace(/\t/g, '  ').length / 2));
        html.push('<li style="margin-left:' + (depth * 1.4) + 'em">' + inline(ul[2], resolve) + '</li>'); i++; continue;
      }
      const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (ol) {
        if (inList !== 'ol') { closeList(); html.push('<ol>'); inList = 'ol'; }
        html.push('<li>' + inline(ol[1], resolve) + '</li>'); i++; continue;
      }
      closeList();
      if (/^>\s?/.test(line)) { html.push('<blockquote>' + inline(line.replace(/^>\s?/, ''), resolve) + '</blockquote>'); i++; continue; }
      if (line.trim() === '') { i++; continue; }
      html.push('<p>' + inline(line, resolve) + '</p>');
      i++;
    }
    if (inCode) html.push('<pre class="code"><code>' + highlightCode(codeBuf.join('\n'), codeLang) + '</code></pre>');
    closeList(); closeTable();
    if (footnotes.length) html.push('<section class="footnotes"><hr><ol>' +
      footnotes.map(f => '<li id="fn-' + esc(f.id) + '">' + inline(f.text, resolve) + '</li>').join('') + '</ol></section>');
    return html.join('\n');
  }

  /* ---------- templates / daily / rename ---------- */
  function applyTemplate(tpl, vars) {
    vars = vars || {};
    const now = vars.now ? new Date(vars.now) : new Date();
    const iso = now.toISOString().slice(0, 10);
    const fmt = (pat, d) => pat.replace(/YYYY/g, d.getFullYear())
      .replace(/MM/g, String(d.getMonth() + 1).padStart(2, '0'))
      .replace(/DD/g, String(d.getDate()).padStart(2, '0'))
      .replace(/HH/g, String(d.getHours()).padStart(2, '0'))
      .replace(/mm/g, String(d.getMinutes()).padStart(2, '0'))
      .replace(/ss/g, String(d.getSeconds()).padStart(2, '0'));
    return String(tpl || '')
      .replace(/\{\{date:([^}]+)\}\}/g, (m, pat) => fmt(pat, now))
      .replace(/\{\{time:([^}]+)\}\}/g, (m, pat) => fmt(pat, now))
      .replace(/\{\{date\}\}/g, iso)
      .replace(/\{\{time\}\}/g, now.toTimeString().slice(0, 5))
      .replace(/\{\{title\}\}/g, vars.title || 'Untitled')
      .replace(/\{\{cursor\}\}/g, '');
  }
  const dailyPath = (date, folder) => (folder ? folder.replace(/\/$/, '') + '/' : 'Daily/') +
    (date ? new Date(date) : new Date()).toISOString().slice(0, 10) + '.md';

  function renameInContent(content, oldTitle, newTitle) {
    const re = new RegExp('(!?\\[\\[)' + oldTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=[#|\\]])', 'gi');
    return String(content || '').replace(re, '$1' + newTitle);
  }

  /* ---------- bases (property tables) ---------- */
  function baseQuery(notes, index, opts) {
    opts = opts || {};
    const rows = [];
    for (const n of notes) {
      const { props, body } = index.parsed.get(n.path) || { props: {}, body: n.content };
      const row = Object.assign({ title: titleOf(n.path), path: n.path, folder: folderOf(n.path),
        tags: extractTags(body, props).join(' '), words: wordCount(body),
        links: (index.links.get(n.path) || []).length,
        backlinks: (index.backlinks.get(n.path) || []).length }, props);
      if (opts.formulas) Object.entries(opts.formulas).forEach(([k, expr]) => { row[k] = evalFormula(expr, row); });
      if (opts.folder && row.folder !== opts.folder) continue;
      if (opts.tag && !extractTags(body, props).includes(String(opts.tag).replace(/^#/, '').toLowerCase())) continue;
      if (opts.where) {
        const m = String(opts.where).match(/^([\w -]+)\s*(>=|<=|!=|=|>|<|contains)\s*(.+)$/i);
        if (m) {
          const v = row[m[1].trim()], want = parseScalar(m[3]);
          const op = m[2].toLowerCase();
          const ok = op === '=' ? String(v) === String(want)
            : op === '!=' ? String(v) !== String(want)
            : op === 'contains' ? String(v || '').toLowerCase().includes(String(want).toLowerCase())
            : op === '>' ? Number(v) > Number(want)
            : op === '<' ? Number(v) < Number(want)
            : op === '>=' ? Number(v) >= Number(want)
            : Number(v) <= Number(want);
          if (!ok) continue;
        }
      }
      rows.push(row);
    }
    if (opts.sort) {
      const k = opts.sort, dir = opts.desc ? -1 : 1;
      rows.sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * dir);
    }
    return rows;
  }

  /* ---------- canvas (Obsidian .canvas compatible shape) ---------- */
  function canvasToJson(cards, edges) {
    return JSON.stringify({
      nodes: cards.map(c => {
        const base = { id: c.id, type: c.type || 'text', x: Math.round(c.x), y: Math.round(c.y), width: c.w || 260, height: c.h || 160 };
        if (c.color) base.color = c.color;
        if (c.type === 'file') base.file = c.file;
        else if (c.type === 'link') base.url = c.url || '';
        else if (c.type === 'group') base.label = c.label || c.text || 'Group';
        else base.text = c.text || '';
        return base;
      }),
      edges: edges.map((e, i) => ({ id: e.id || 'e' + i, fromNode: e.from, toNode: e.to, label: e.label || '' }))
    }, null, 2);
  }
  function canvasFromJson(json) {
    const data = typeof json === 'string' ? JSON.parse(json) : json;
    return {
      cards: (data.nodes || []).map(n => ({
        id: n.id, type: ['file','link','group'].includes(n.type) ? n.type : 'text',
        file: n.file || '', url: n.url || '', label: n.label || '', color: n.color || '',
        text: n.text || n.label || '', x: n.x || 0, y: n.y || 0, w: n.width || 260, h: n.height || 160
      })),
      edges: (data.edges || []).map(e => ({ id: e.id, from: e.fromNode, to: e.toNode, label: e.label || '' }))
    };
  }

  /* ---------- related / local AI fallback ---------- */
  function relatedNotes(notes, index, path, limit) {
    const me = notes.find(n => n.path === path);
    if (!me) return [];
    const myTags = new Set(extractTags(index.parsed.get(path).body, index.parsed.get(path).props));
    const myWords = new Set(tokenize(index.parsed.get(path).body).filter(w => w.length > 3));
    const linked = new Set([...(index.links.get(path) || []), ...(index.backlinks.get(path) || [])]);
    return notes.filter(n => n.path !== path).map(n => {
      const p = index.parsed.get(n.path);
      const tags = extractTags(p.body, p.props);
      const sharedTags = tags.filter(t => myTags.has(t));
      const words = tokenize(p.body).filter(w => w.length > 3);
      const sharedWords = [...new Set(words)].filter(w => myWords.has(w)).length;
      const score = sharedTags.length * 10 + Math.min(sharedWords, 20) + (linked.has(n.path) ? 5 : 0);
      return { path: n.path, title: titleOf(n.path), score, sharedTags, linked: linked.has(n.path) };
    }).filter(r => r.score > 0).sort((a, b) => b.score - a.score).slice(0, limit || 8);
  }
  function extractiveSummary(text, maxSentences) {
    const { body } = parseFrontmatter(text);
    const sentences = body.replace(/[#>*`\-|\[\]]/g, ' ').split(/(?<=[.!?])\s+/)
      .map(s => s.trim()).filter(s => s.length > 30);
    if (!sentences.length) return body.trim().slice(0, 280);
    const freq = new Map();
    tokenize(body).forEach(w => freq.set(w, (freq.get(w) || 0) + 1));
    return sentences.map((s, i) => ({
      s, i, score: tokenize(s).reduce((a, w) => a + (freq.get(w) || 0), 0) / Math.max(1, tokenize(s).length)
    })).sort((a, b) => b.score - a.score).slice(0, maxSentences || 3)
      .sort((a, b) => a.i - b.i).map(x => x.s).join(' ');
  }

  /* ---------- ZIP (stored write, central-directory read) ---------- */
  const CRC_TABLE = (() => {
    const t = new Int32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function zipWrite(files) {
    const enc = new TextEncoder();
    const chunks = [], central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.path);
      const data = typeof f.content === 'string' ? enc.encode(f.content) : f.content;
      const crc = crc32(data);
      const head = new DataView(new ArrayBuffer(30));
      head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true);
      head.setUint16(6, 0x0800, true); head.setUint16(8, 0, true);
      head.setUint32(14, crc, true);
      head.setUint32(18, data.length, true); head.setUint32(22, data.length, true);
      head.setUint16(26, name.length, true);
      chunks.push(new Uint8Array(head.buffer), name, data);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true);
      cen.setUint16(8, 0x0800, true); cen.setUint32(16, crc, true);
      cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true);
      cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const cenSize = central.reduce((a, c) => a + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cenSize, true); end.setUint32(16, offset, true);
    const all = [...chunks, ...central, new Uint8Array(end.buffer)];
    const total = all.reduce((a, c) => a + c.length, 0);
    const out = new Uint8Array(total);
    let at = 0; all.forEach(c => { out.set(c, at); at += c.length; });
    return out;
  }
  function zipList(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const dec = new TextDecoder();
    const entries = [];
    let i = 0;
    while (i + 30 <= bytes.length && view.getUint32(i, true) === 0x04034b50) {
      const method = view.getUint16(i + 8, true);
      const compSize = view.getUint32(i + 18, true);
      const nameLen = view.getUint16(i + 26, true);
      const extraLen = view.getUint16(i + 28, true);
      const name = dec.decode(bytes.slice(i + 30, i + 30 + nameLen));
      const dataStart = i + 30 + nameLen + extraLen;
      entries.push({ path: name, method, data: bytes.slice(dataStart, dataStart + compSize) });
      i = dataStart + compSize;
    }
    return entries;
  }

  /* ---------- plugin manifest validation (safe declarative extensions) ---------- */
  function validatePlugin(manifest) {
    const errors = [];
    if (!manifest || typeof manifest !== 'object') return { ok: false, errors: ['manifest must be an object'] };
    if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(manifest.id || '')) errors.push('id: lowercase letters, digits, dashes');
    if (!manifest.name) errors.push('name required');
    const allowed = ['insert-template','open-note','daily-note','graph','search','canvas','bases','tasks','history','publish','clipper','word-count','random-note','outline','backlinks','calendar','pomodoro','kanban','mindmap','flashcards','excalidraw-lite'];
    (manifest.commands || []).forEach((c, i) => {
      if (!c.title) errors.push('commands[' + i + '].title required');
      if (!allowed.includes(c.action)) errors.push('commands[' + i + '].action not allowed: ' + c.action);
    });
    if (manifest.code) errors.push('arbitrary code is not accepted; use declarative commands');
    return { ok: errors.length === 0, errors };
  }

  function vaultStats(notes, index) {
    const tasks = notes.flatMap(n => extractTasks(n.content, n.path));
    return {
      notes: notes.length,
      words: notes.reduce((a, n) => a + wordCount(n.content), 0),
      links: index.edges.length,
      tags: index.tags.size,
      orphans: index.orphans.length,
      unresolved: [...index.unresolved.values()].reduce((a, v) => a + v.length, 0),
      tasksOpen: tasks.filter(t => !t.done).length,
      tasksDone: tasks.filter(t => t.done).length
    };
  }

  /* ---------- v2: properties / types ---------- */
  function propertyType(v) {
    if (Array.isArray(v)) return 'list';
    if (typeof v === 'boolean') return 'checkbox';
    if (typeof v === 'number') return 'number';
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return 'date';
    if (/^\d{4}-\d{2}-\d{2}T/.test(String(v))) return 'datetime';
    if (/^https?:\/\//.test(String(v))) return 'url';
    if (/^\[\[.*\]\]$/.test(String(v))) return 'link';
    return 'text';
  }
  function propertySchema(notes, index) {
    const schema = {};
    for (const n of notes) {
      const props = (index.parsed.get(n.path) || {}).props || {};
      Object.entries(props).forEach(([k, v]) => {
        if (!schema[k]) schema[k] = { name: k, types: {}, count: 0, values: [] };
        const t = propertyType(v);
        schema[k].types[t] = (schema[k].types[t] || 0) + 1;
        schema[k].count++;
        if (!Array.isArray(v) && schema[k].values.length < 20 && !schema[k].values.includes(v)) schema[k].values.push(v);
      });
    }
    Object.values(schema).forEach(s2 => { s2.type = Object.entries(s2.types).sort((a,b)=>b[1]-a[1])[0][0]; });
    return schema;
  }
  function setProperty(content, key, value) {
    const { props, body } = parseFrontmatter(content);
    if (value === null || value === undefined || value === '') delete props[key];
    else props[key] = value;
    return stringifyProps(props) + body.replace(/^\n+/, '');
  }

  /* ---------- v2: search operators ---------- */
  function parseSearchQuery(q) {
    const terms = [], phrases = [], excludes = [], filters = [];
    const re = /(-)?(?:"([^"]+)"|(\w+):([^\s]+)|(\/[^\s]+\/)|([^\s]+))/g;
    let m, orNext = false;
    while ((m = re.exec(String(q || '')))) {
      if (m[6] === 'OR') { orNext = true; continue; }
      const item = { or: orNext }; orNext = false;
      if (m[2]) { item.phrase = m[2].toLowerCase(); phrases.push(item); }
      else if (m[3] && ['tag','path','file','content','prop','folder','link','task'].includes(m[3].toLowerCase())) {
        item.field = m[3].toLowerCase(); item.value = m[4].toLowerCase(); filters.push(item);
      } else if (m[5]) { item.regex = m[5].slice(1, -1); terms.push(item); }
      else if (m[6]) { item.term = m[6].toLowerCase().replace(/^#/, ''); (m[1] ? excludes : terms).push(item); }
      if (m[1] && (m[2] || m[3])) excludes.push(item);
    }
    return { terms, phrases, excludes, filters };
  }
  function searchOperators(notes, index, query, limit) {
    const parsedQ = parseSearchQuery(query);
    const out = [];
    for (const n of notes) {
      const p = index.parsed.get(n.path) || { props: {}, body: n.content };
      const title = titleOf(n.path), bodyLow = p.body.toLowerCase(), titleLow = title.toLowerCase();
      const tags = (index.tagsByPath && index.tagsByPath.get(n.path)) || extractTags(p.body, p.props);
      let ok = true, score = 0;
      const matchTerm = it => {
        if (it.phrase) return bodyLow.includes(it.phrase) || titleLow.includes(it.phrase);
        if (it.regex) { try { return new RegExp(it.regex, 'i').test(p.body); } catch (e) { return false; } }
        return bodyLow.includes(it.term) || titleLow.includes(it.term) || tags.includes(it.term);
      };
      const positives = [...parsedQ.terms, ...parsedQ.phrases];
      if (positives.length) {
        const orGroups = [[]];
        positives.forEach(it => { if (it.or && orGroups[orGroups.length-1].length) orGroups.push([]); orGroups[orGroups.length-1].push(it); });
        // AND across groups, OR inside a group when flagged
        ok = positives.some(it => it.or)
          ? positives.some(matchTerm)
          : positives.every(matchTerm);
        score += positives.filter(matchTerm).length * 10;
        if (titleLow.includes(String(query).toLowerCase().trim())) score += 40;
      }
      if (ok) for (const f of parsedQ.filters) {
        if (f.field === 'tag') ok = tags.some(t => t === f.value.replace(/^#/, '') || t.startsWith(f.value.replace(/^#/, '') + '/'));
        else if (f.field === 'path' || f.field === 'folder') ok = n.path.toLowerCase().includes(f.value);
        else if (f.field === 'file') ok = titleLow.includes(f.value);
        else if (f.field === 'content') ok = bodyLow.includes(f.value);
        else if (f.field === 'link') ok = (index.links.get(n.path) || []).some(x => x.toLowerCase().includes(f.value));
        else if (f.field === 'task') ok = extractTasks(p.body, n.path).some(t => f.value === 'open' ? !t.done : f.value === 'done' ? t.done : t.text.toLowerCase().includes(f.value));
        else if (f.field === 'prop') {
          const eq = f.value.indexOf('=');
          ok = eq > 0 ? String(p.props[f.value.slice(0, eq)] ?? '').toLowerCase() === f.value.slice(eq + 1)
                      : Object.keys(p.props).some(k => k.toLowerCase() === f.value);
        }
        if (!ok) break; score += 15;
      }
      if (ok && parsedQ.excludes.some(matchTerm)) ok = false;
      if (ok && (positives.length || parsedQ.filters.length)) {
        const at = Math.max(0, bodyLow.indexOf((positives[0] && (positives[0].term || positives[0].phrase)) || ''));
        out.push({ path: n.path, title, score, tags, snippet: p.body.slice(Math.max(0, at - 30), at + 100).replace(/\s+/g, ' ') });
      }
    }
    return out.sort((a, b) => b.score - a.score).slice(0, limit || 50);
  }

  /* ---------- v2: recurring tasks ---------- */
  function extractRecurrence(text) {
    const m = String(text || '').match(/(?:🔁|every)\s+(\d+)?\s*(day|days|week|weeks|month|months|year|years|daily|weekly|monthly)/i);
    if (!m) return null;
    const unitRaw = m[2].toLowerCase();
    const unit = unitRaw.startsWith('day') || unitRaw === 'daily' ? 'day'
      : unitRaw.startsWith('week') || unitRaw === 'weekly' ? 'week'
      : unitRaw.startsWith('month') || unitRaw === 'monthly' ? 'month' : 'year';
    return { every: Number(m[1] || 1), unit };
  }
  function nextDueDate(dueIso, rec, fromIso) {
    const base = new Date((dueIso || fromIso || new Date().toISOString().slice(0,10)) + 'T12:00:00Z');
    if (!rec) return dueIso || '';
    if (rec.unit === 'day') base.setUTCDate(base.getUTCDate() + rec.every);
    else if (rec.unit === 'week') base.setUTCDate(base.getUTCDate() + rec.every * 7);
    else if (rec.unit === 'month') base.setUTCMonth(base.getUTCMonth() + rec.every);
    else base.setUTCFullYear(base.getUTCFullYear() + rec.every);
    return base.toISOString().slice(0, 10);
  }
  function completeTaskLine(line, todayIso) {
    const rec = extractRecurrence(line);
    const doneLine = String(line).replace(/\[( |x|X)\]/, '[x]');
    if (!rec) return { lines: [doneLine], recurring: false, nextDue: '' };
    const due = (String(line).match(/(?:📅|due:?)\s*(\d{4}-\d{2}-\d{2})/i) || [])[1] || todayIso;
    const next = nextDueDate(due, rec, todayIso);
    let nextLine = String(line).replace(/\[( |x|X)\]/, '[ ]');
    nextLine = /📅\s*\d{4}-\d{2}-\d{2}/.test(nextLine)
      ? nextLine.replace(/📅\s*\d{4}-\d{2}-\d{2}/, '📅 ' + next)
      : nextLine + ' 📅 ' + next;
    return { lines: [doneLine, nextLine], recurring: true, nextDue: next };
  }

  /* ---------- v2: graph groups / filters ---------- */
  function graphGroups(index, groupBy) {
    const groups = new Map();
    index.nodes.forEach(n => {
      const p = index.parsed.get(n.id) || { props: {} };
      let keys = ['(none)'];
      if (groupBy === 'folder') keys = [n.folder || '(root)'];
      else if (groupBy === 'tag') keys = n.tags.length ? n.tags : ['(untagged)'];
      else if (groupBy === 'status') keys = [String(p.props.status || '(no status)')];
      else if (groupBy && groupBy.startsWith('prop:')) keys = [String(p.props[groupBy.slice(5)] ?? '(empty)')];
      keys.forEach(k => { if (!groups.has(k)) groups.set(k, []); groups.get(k).push(n.id); });
    });
    return [...groups.entries()].map(([name, ids]) => ({ name, count: ids.length, ids }))
      .sort((a, b) => b.count - a.count);
  }
  function filterGraph(data, opts) {
    opts = opts || {};
    let nodes = data.nodes.slice();
    if (opts.hideOrphans) {
      const linked = new Set(); data.edges.forEach(e => { linked.add(e.source); linked.add(e.target); });
      nodes = nodes.filter(n => linked.has(n.id));
    }
    if (opts.query) {
      const q = String(opts.query).toLowerCase().replace(/^#/, '');
      nodes = nodes.filter(n => n.label.toLowerCase().includes(q) || n.folder.toLowerCase().includes(q) || n.tags.some(t => t.includes(q)));
    }
    if (opts.group && opts.groupIds) { const keep = new Set(opts.groupIds); nodes = nodes.filter(n => keep.has(n.id)); }
    if (opts.maxNodes && nodes.length > opts.maxNodes) nodes = nodes.slice().sort((a,b)=>b.degree-a.degree).slice(0, opts.maxNodes);
    const keep = new Set(nodes.map(n => n.id));
    return { nodes, edges: data.edges.filter(e => keep.has(e.source) && keep.has(e.target)) };
  }

  /* ---------- v2: bases views ---------- */
  function groupRows(rows, key) {
    const groups = new Map();
    rows.forEach(r => {
      const k = String(r[key] ?? '(empty)');
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    });
    return [...groups.entries()].map(([name, items]) => ({ name, count: items.length, items }))
      .sort((a, b) => b.count - a.count);
  }
  function coverOf(note) {
    const m = String(note.content || '').match(/!\[[^\]]*\]\(([^)\s]+)\)/) ||
              String(note.content || '').match(/cover:\s*(\S+)/);
    return m ? m[1] : '';
  }

  /* ---------- v2: PDF / audio links ---------- */
  function extractMediaLinks(text) {
    const out = [];
    const re = /!?\[\[([^\]|#]+\.(pdf|mp3|wav|ogg|m4a|flac|png|jpe?g|gif|webp|svg|mp4|webm))(?:#page=(\d+))?(?:\|([^\]]+))?\]\]/gi;
    let m;
    while ((m = re.exec(String(text || '')))) {
      const ext = m[2].toLowerCase();
      out.push({ file: m[1].trim(), ext, page: m[3] ? Number(m[3]) : null,
        kind: ext === 'pdf' ? 'pdf' : ['mp3','wav','ogg','m4a','flac'].includes(ext) ? 'audio'
          : ['mp4','webm'].includes(ext) ? 'video' : 'image', alias: (m[4] || '').trim() });
    }
    return out;
  }
  function pdfAnnotationNote(file, page, quote) {
    return `## Annotation — ${file}${page ? ' p.' + page : ''}\n\n> ${quote || ''}\n\n![[${file}${page ? '#page=' + page : ''}]]\n`;
  }

  /* ---------- v2: live preview blocks ---------- */
  function livePreviewBlocks(content, cursorLine, resolve) {
    const { body } = parseFrontmatter(content);
    const lines = body.split('\n');
    const blocks = [];
    let buf = [], start = 0;
    const flush = end => { if (buf.length) blocks.push({ start, end, text: buf.join('\n') }); buf = []; };
    lines.forEach((line, i) => {
      if (line.trim() === '') { flush(i - 1); start = i + 1; }
      else { if (!buf.length) start = i; buf.push(line); }
    });
    flush(lines.length - 1);
    return blocks.map(b => ({
      ...b, active: cursorLine >= b.start && cursorLine <= b.end,
      html: markdownToHtml(b.text, resolve)
    }));
  }

  /* ---------- v2: history snapshots / diff ---------- */
  function makeSnapshot(notes, label, now) {
    return { id: 'snap-' + Date.now().toString(36), label: label || 'Snapshot',
      at: now || new Date().toISOString(),
      notes: notes.map(n => ({ path: n.path, content: n.content })) };
  }
  function diffLines(a, b) {
    const A = String(a || '').split('\n'), B = String(b || '').split('\n');
    const dp = Array.from({ length: A.length + 1 }, () => new Uint32Array(B.length + 1));
    for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--)
      dp[i][j] = A[i] === B[j] ? dp[i+1][j+1] + 1 : Math.max(dp[i+1][j], dp[i][j+1]);
    const out = []; let i = 0, j = 0;
    while (i < A.length && j < B.length) {
      if (A[i] === B[j]) { out.push({ type: 'same', text: A[i] }); i++; j++; }
      else if (dp[i+1][j] >= dp[i][j+1]) { out.push({ type: 'del', text: A[i] }); i++; }
      else { out.push({ type: 'add', text: B[j] }); j++; }
    }
    while (i < A.length) out.push({ type: 'del', text: A[i++] });
    while (j < B.length) out.push({ type: 'add', text: B[j++] });
    return out;
  }
  function snapshotDiff(snapshot, notes) {
    const before = new Map(snapshot.notes.map(n => [n.path, n.content]));
    const after = new Map(notes.map(n => [n.path, n.content]));
    return {
      added: [...after.keys()].filter(p => !before.has(p)),
      removed: [...before.keys()].filter(p => !after.has(p)),
      changed: [...after.keys()].filter(p => before.has(p) && before.get(p) !== after.get(p))
    };
  }

  /* ---------- v2: publish + web clipper ---------- */
  function publishHtml(notes, index, title) {
    const nav = notes.map(n => `<li><a href="#${slugify(n.path)}">${esc(titleOf(n.path))}</a></li>`).join('');
    const body = notes.map(n =>
      `<article id="${slugify(n.path)}"><h1>${esc(titleOf(n.path))}</h1>${markdownToHtml(n.content, t => index.resolve(t))}</article>`).join('\n');
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
      `<title>${esc(title || 'Published notes')}</title><style>body{font-family:system-ui;max-width:860px;margin:auto;padding:24px;line-height:1.65}` +
      `nav{background:#f3f0ff;border-radius:12px;padding:12px 20px}article{border-top:1px solid #ddd;padding:20px 0}img{max-width:100%}</style></head>` +
      `<body><h1>${esc(title || 'Published notes')}</h1><nav><ul>${nav}</ul></nav>${body}` +
      `<footer><p>Published locally with GraphNote Studio. No tracking.</p></footer></body></html>`;
  }
  function clipToNote(clip) {
    clip = clip || {};
    const title = String(clip.title || 'Web clip').trim();
    return { path: 'Clippings/' + title.replace(/[\\/:*?"<>|]/g, '-') + '.md',
      content: `---\nsource: ${clip.url || ''}\nclipped: ${clip.at || new Date().toISOString().slice(0,10)}\ntags: [clipping]\n---\n# ${title}\n\n` +
        (clip.url ? `Source: ${clip.url}\n\n` : '') + String(clip.text || '').trim() + '\n' };
  }
  function bookmarkletCode(appUrl) {
    const js = `(function(){var t=document.title,u=location.href,s=String(getSelection()||'');` +
      `var body=s||document.body.innerText.slice(0,12000);` +
      `location.href=${JSON.stringify(appUrl || '')}+'#clip='+encodeURIComponent(JSON.stringify({title:t,url:u,text:body}));})();`;
    return 'javascript:' + encodeURIComponent(js);
  }

  /* ---------- v2: custom CSS sanitize + built-in plugins ---------- */
  function sanitizeCss(css) {
    return String(css || '')
      .replace(/@import[^;]+;/gi, '')
      .replace(/url\s*\([^)]*\)/gi, '')
      .replace(/expression\s*\([^)]*\)/gi, '')
      .replace(/javascript:/gi, '')
      .replace(/<\/?style[^>]*>/gi, '');
  }
  const BUILTIN_PLUGINS = [
    ['daily-note','Daily notes'],['graph','Graph'],['canvas','Canvas'],['bases','Bases'],
    ['tasks','Tasks'],['calendar','Calendar'],['templates','Templates'],['outline','Outline'],
    ['backlinks','Backlinks'],['search','Search operators'],['history','Version history'],
    ['publish','Publish HTML'],['clipper','Web clipper'],['word-count','Word count'],
    ['random-note','Random note'],['pomodoro','Pomodoro'],['kanban','Kanban from tasks'],
    ['mindmap','Mind map'],['flashcards','Flashcards'],['excalidraw-lite','Sketch cards'],
    ['audio','Audio notes'],['pdf','PDF annotations'],['properties','Properties'],['themes','Themes + CSS'],
    ['bookmarks','Bookmarks'],['command-palette','Command palette'],['slash-commands','Slash commands'],
    ['footnotes','Footnotes'],['note-composer','Note composer'],['page-preview','Page preview'],
    ['slides','Slides'],['unique-note','Unique note creator'],['web-viewer','Web viewer'],
    ['workspaces','Workspaces'],['audio-recorder','Audio recorder'],['importer','Importer'],
    ['maps','Map view'],['file-recovery','File recovery'],['unlinked-mentions','Unlinked mentions']
  ].map(([id, name]) => ({ id, name, builtin: true }));
  function flashcardsFromNote(content) {
    const cards = [];
    String(content || '').split('\n').forEach(line => {
      const m = line.match(/^(.{3,120}?)\s*::\s*(.+)$/);
      if (m) cards.push({ front: m[1].trim(), back: m[2].trim() });
    });
    return cards;
  }
  function kanbanFromTasks(tasks) {
    return {
      todo: tasks.filter(t => !t.done && !t.due),
      scheduled: tasks.filter(t => !t.done && t.due),
      done: tasks.filter(t => t.done)
    };
  }


  /* ---------- v3: math / mermaid / code / footnotes ---------- */
  function texToHtml(tex) {
    let out = esc(String(tex || '').trim());
    const greek = { alpha:'α', beta:'β', gamma:'γ', delta:'δ', epsilon:'ε', lambda:'λ', mu:'μ', pi:'π', sigma:'σ', theta:'θ', omega:'ω', infty:'∞', sum:'Σ', prod:'Π', int:'∫', sqrt:'√', times:'×', cdot:'·', leq:'≤', geq:'≥', neq:'≠', approx:'≈', rightarrow:'→', leftarrow:'←', pm:'±', div:'÷' };
    out = out.replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '<span class="frac"><span>$1</span><span>$2</span></span>');
    out = out.replace(/\\sqrt\{([^}]*)\}/g, '√($1)');
    out = out.replace(/\\([a-zA-Z]+)/g, (m, name) => greek[name] || name);
    out = out.replace(/\^\{([^}]*)\}/g, '<sup>$1</sup>').replace(/\^(\w)/g, '<sup>$1</sup>');
    out = out.replace(/_\{([^}]*)\}/g, '<sub>$1</sub>').replace(/_(\w)/g, '<sub>$1</sub>');
    return out.replace(/[{}]/g, '');
  }
  function highlightCode(code, lang) {
    const src = String(code || '');
    const re = /(\/\/[^\n]*)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|\b(const|let|var|function|return|if|else|for|while|class|import|from|export|new|await|async|def|print|True|False|None|true|false|null|public|static|void|int|string|fn|mut|impl|match)\b|\b(\d+(?:\.\d+)?)\b/g;
    let out = '', last = 0, m;
    while ((m = re.exec(src))) {
      out += esc(src.slice(last, m.index));
      const cls = m[1] ? 'tok-com' : m[2] ? 'tok-str' : m[3] ? 'tok-kw' : 'tok-num';
      out += '<span class="' + cls + '">' + esc(m[0]) + '</span>';
      last = m.index + m[0].length;
    }
    return out + esc(src.slice(last));
  }
  function renderMermaid(code) {
    const nodes = new Map(), edges = [];
    const clean = s => s.trim().replace(/[\[\](){}]/g, '').slice(0, 40);
    String(code || '').split('\n').forEach(line => {
      const m = line.match(/^\s*([\w-]+)(?:\[[^\]]*\]|\([^)]*\)|\{[^}]*\})?\s*(?:-->|---|-\.->|==>)(?:\|([^|]*)\|)?\s*([\w-]+)(?:\[([^\]]*)\]|\(([^)]*)\)|\{([^}]*)\})?/);
      if (m) {
        const srcLabel = (line.match(/^\s*[\w-]+\[([^\]]*)\]/) || line.match(/^\s*[\w-]+\(([^)]*)\)/) || [])[1];
        nodes.set(m[1], srcLabel ? clean(srcLabel) : (nodes.get(m[1]) || clean(m[1])));
        const label = m[4] || m[5] || m[6];
        nodes.set(m[3], label ? clean(label) : (nodes.get(m[3]) || clean(m[3])));
        edges.push({ from: m[1], to: m[3], label: (m[2] || '').trim() });
      } else {
        const single = line.match(/^\s*([\w-]+)(?:\[([^\]]*)\]|\(([^)]*)\))/);
        if (single) nodes.set(single[1], clean(single[2] || single[3] || single[1]));
      }
    });
    if (!nodes.size) return '<pre>' + esc(code) + '</pre>';
    const ids = [...nodes.keys()];
    const depth = new Map(ids.map(id => [id, 0]));
    for (let pass = 0; pass < ids.length; pass++)
      edges.forEach(e => { if (depth.get(e.to) <= depth.get(e.from)) depth.set(e.to, depth.get(e.from) + 1); });
    const layers = new Map();
    ids.forEach(id => { const d = depth.get(id); if (!layers.has(d)) layers.set(d, []); layers.get(d).push(id); });
    const pos = new Map(); let maxRow = 1;
    [...layers.entries()].sort((a,b)=>a[0]-b[0]).forEach(([d, row]) => {
      maxRow = Math.max(maxRow, row.length);
      row.forEach((id, i) => pos.set(id, { x: 90 + i * 170, y: 45 + d * 95 }));
    });
    const w = Math.max(320, maxRow * 170 + 40), h = 60 + layers.size * 95;
    const lines = edges.map(e => {
      const a = pos.get(e.from), b = pos.get(e.to);
      return `<line x1="${a.x}" y1="${a.y + 22}" x2="${b.x}" y2="${b.y - 22}" stroke="var(--accent)" marker-end="url(#marr)"/>` +
        (e.label ? `<text x="${(a.x+b.x)/2}" y="${(a.y+b.y)/2}" class="mermaid-label">${esc(e.label)}</text>` : '');
    }).join('');
    const boxes = ids.map(id => {
      const p = pos.get(id);
      return `<g><rect x="${p.x-70}" y="${p.y-22}" width="140" height="44" rx="10" class="mermaid-node"/><text x="${p.x}" y="${p.y+5}" text-anchor="middle" class="mermaid-text">${esc(nodes.get(id))}</text></g>`;
    }).join('');
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img"><defs><marker id="marr" markerWidth="8" markerHeight="8" refX="8" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6" fill="var(--accent)"/></marker></defs>${lines}${boxes}</svg>`;
  }
  function extractFootnotes(text) {
    const out = [];
    String(text || '').split('\n').forEach(line => {
      const m = line.match(/^\[\^([^\]]+)\]:\s*(.*)$/);
      if (m) out.push({ id: m[1], text: m[2] });
    });
    return out;
  }
  function extractBlockRefs(text) {
    const out = [];
    String(text || '').split('\n').forEach((line, i) => {
      const m = line.match(/\^([\w-]+)\s*$/);
      if (m) out.push({ id: m[1], line: i, text: line.replace(/\^[\w-]+\s*$/, '').trim() });
    });
    return out;
  }
  function unlinkedMentions(notes, index, path) {
    const title = titleOf(path);
    if (title.length < 3) return [];
    const re = new RegExp('(?<!\\[\\[)\\b' + title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b(?!\\]\\])', 'i');
    return notes.filter(n => n.path !== path &&
      !(index.links.get(n.path) || []).includes(path) && re.test(n.content))
      .map(n => ({ path: n.path, title: titleOf(n.path) }));
  }
  function tagTree(index) {
    const root = {};
    [...index.tags.entries()].forEach(([tag, paths]) => {
      let cur = root;
      tag.split('/').forEach(part => {
        cur[part] = cur[part] || { count: 0, children: {} };
        cur[part].count += paths.length;
        cur = cur[part].children;
      });
    });
    return root;
  }
  function renameTag(content, oldTag, newTag) {
    const o = String(oldTag).replace(/^#/, ''), n = String(newTag).replace(/^#/, '');
    return String(content || '').replace(new RegExp('#' + o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w/-])', 'g'), '#' + n);
  }
  function propertiesView(notes, index) {
    return Object.values(propertySchema(notes, index))
      .map(s2 => ({ ...s2, inconsistent: Object.keys(s2.types).length > 1 }))
      .sort((a, b) => b.count - a.count);
  }
  function evalFormula(expr, row) {
    row = row || {};
    const src = String(expr || '');
    let i = 0;
    const peek = () => src[i];
    const skip = () => { while (src[i] === ' ') i++; };
    function parseOr() { let v = parseAnd(); skip(); while (src.startsWith('||', i)) { i += 2; const r = parseAnd(); v = !!(v || r); skip(); } return v; }
    function parseAnd() { let v = parseCmp(); skip(); while (src.startsWith('&&', i)) { i += 2; const r = parseCmp(); v = !!(v && r); skip(); } return v; }
    function parseCmp() {
      let v = parseAdd(); skip();
      for (const op of ['==','!=','>=','<=','>','<']) if (src.startsWith(op, i)) {
        i += op.length; const r = parseAdd();
        v = op === '==' ? v == r : op === '!=' ? v != r : op === '>=' ? v >= r : op === '<=' ? v <= r : op === '>' ? v > r : v < r;
        skip(); break;
      }
      return v;
    }
    function parseAdd() { let v = parseMul(); skip(); while (peek() === '+' || peek() === '-') { const op = src[i++]; const r = parseMul(); v = op === '+' ? (typeof v === 'string' || typeof r === 'string' ? String(v) + String(r) : Number(v) + Number(r)) : Number(v) - Number(r); skip(); } return v; }
    function parseMul() { let v = parseUnary(); skip(); while (peek() === '*' || peek() === '/' || peek() === '%') { const op = src[i++]; const r = parseUnary(); v = op === '*' ? Number(v) * Number(r) : op === '/' ? (Number(r) === 0 ? 0 : Number(v) / Number(r)) : Number(v) % Number(r); skip(); } return v; }
    function parseUnary() { skip(); if (peek() === '!') { i++; return !parseUnary(); } if (peek() === '-') { i++; return -Number(parseUnary()); } return parseAtom(); }
    function parseAtom() {
      skip();
      if (peek() === '(') { i++; const v = parseOr(); skip(); if (peek() === ')') i++; return v; }
      if (peek() === '"' || peek() === "'") { const q = src[i++]; let s2 = ''; while (i < src.length && src[i] !== q) s2 += src[i++]; i++; return s2; }
      const num = src.slice(i).match(/^\d+(\.\d+)?/);
      if (num) { i += num[0].length; return Number(num[0]); }
      const id = src.slice(i).match(/^[A-Za-z_][\w ]*/);
      if (id) {
        const name = id[0].trim(); i += id[0].length; skip();
        if (peek() === '(') {
          i++; const args = [];
          skip(); if (peek() !== ')') { args.push(parseOr()); skip(); while (peek() === ',') { i++; args.push(parseOr()); skip(); } }
          if (peek() === ')') i++;
          return callFn(name.toLowerCase(), args);
        }
        if (name === 'true') return true;
        if (name === 'false') return false;
        if (name === 'today') return new Date().toISOString().slice(0, 10);
        return row[name] !== undefined ? row[name] : '';
      }
      i++; return '';
    }
    function callFn(name, args) {
      if (name === 'if') return args[0] ? args[1] : args[2];
      if (name === 'len' || name === 'length') return String(args[0] ?? '').length;
      if (name === 'round') return Math.round(Number(args[0]) * 100) / 100;
      if (name === 'lower') return String(args[0] ?? '').toLowerCase();
      if (name === 'upper') return String(args[0] ?? '').toUpperCase();
      if (name === 'contains') return String(args[0] ?? '').toLowerCase().includes(String(args[1] ?? '').toLowerCase());
      if (name === 'concat') return args.map(a => String(a ?? '')).join('');
      if (name === 'min') return Math.min(...args.map(Number));
      if (name === 'max') return Math.max(...args.map(Number));
      if (name === 'abs') return Math.abs(Number(args[0]));
      if (name === 'daysbetween') return Math.round((new Date(args[1]) - new Date(args[0])) / 86400000);
      if (name === 'link') return '[[' + String(args[0] ?? '') + ']]';
      return '';
    }
    try { const v = parseOr(); return typeof v === 'number' && !isFinite(v) ? 0 : v; }
    catch (e) { return ''; }
  }
  function baseSummaries(rows, field) {
    const nums = rows.map(r => Number(r[field])).filter(v => !isNaN(v));
    if (!nums.length) return { count: rows.length };
    const sum = nums.reduce((a,b)=>a+b,0);
    return { count: rows.length, sum, avg: Math.round(sum / nums.length * 100) / 100,
      min: Math.min(...nums), max: Math.max(...nums) };
  }
  function parseBaseFile(text) {
    const out = { filters: '', formulas: {}, views: [] };
    let section = '';
    String(text || '').split('\n').forEach(line => {
      const top = line.match(/^(\w+):\s*(.*)$/);
      if (top && !/^\s/.test(line)) { section = top[1]; if (section === 'filters' && top[2]) out.filters = top[2]; return; }
      const kv = line.match(/^\s+([\w -]+):\s*(.+)$/);
      if (section === 'formulas' && kv) out.formulas[kv[1].trim()] = kv[2].trim();
      if (section === 'views' && /type:\s*(\w+)/.test(line)) out.views.push({ type: line.match(/type:\s*(\w+)/)[1] });
      if (section === 'filters' && /-\s+(.+)/.test(line)) out.filters = line.match(/-\s+(.+)/)[1];
    });
    return out;
  }
  function mergeNotes(a, b) {
    return String(a || '').replace(/\s+$/, '') + '\n\n' + String(b || '').replace(/^\s+/, '');
  }
  function splitNote(content, headingText) {
    const lines = String(content || '').split('\n');
    const at = lines.findIndex((l, idx) => idx > 0 && /^#{1,6}\s+/.test(l) &&
      (!headingText || l.replace(/^#+\s+/, '').trim().toLowerCase() === String(headingText).toLowerCase()));
    if (at <= 0) return null;
    return { head: lines.slice(0, at).join('\n').replace(/\s+$/, '') + '\n',
             tail: lines.slice(at).join('\n'), title: lines[at].replace(/^#+\s+/, '').trim() };
  }
  function slidesFromNote(content) {
    const { body } = parseFrontmatter(content);
    return body.split(/\n---\s*\n|\n(?=# )/).map(s2 => s2.trim()).filter(Boolean)
      .map(s2 => ({ title: (s2.match(/^#+\s+(.+)$/m) || [])[1] || 'Slide', markdown: s2 }));
  }
  function uniqueNotePath(existingPaths, now) {
    const d = now ? new Date(now) : new Date();
    const stamp = d.toISOString().slice(0, 10) + ' ' + d.toTimeString().slice(0, 5).replace(':', '');
    let path = 'Unique/' + stamp + '.md', n = 2;
    while (existingPaths.includes(path)) path = 'Unique/' + stamp + ' ' + (n++) + '.md';
    return path;
  }
  function toggleBookmark(bookmarks, item) {
    const key = item.type + ':' + item.target;
    return bookmarks.some(b => b.type + ':' + b.target === key)
      ? bookmarks.filter(b => b.type + ':' + b.target !== key)
      : [...bookmarks, { type: item.type, target: item.target, title: item.title || item.target }];
  }
  const COMMANDS = [
    ['new-note','Create new note'],['daily-note','Open daily note'],['unique-note','Create unique note'],
    ['graph','Open graph view'],['canvas','Open canvas'],['bases','Open bases'],
    ['tasks','Open tasks & calendar'],['search','Search vault'],['quick-switcher','Quick switcher'],
    ['template','Insert template'],['bookmark','Bookmark current note'],['slides','Present slides'],
    ['merge-note','Merge current note into another'],['split-note','Split note at heading'],
    ['record-audio','Record audio into note'],['web-viewer','Open web viewer'],['workspaces','Workspaces'],
    ['history','Version history / file recovery'],['publish','Publish vault HTML'],['export','Export vault ZIP'],
    ['import','Import vault'],['random-note','Open random note'],['find-replace','Find & replace'],
    ['properties','Properties view'],['footnotes','Footnotes view'],['tags','Tags view'],
    ['rename-tag','Rename tag everywhere'],['maps','Map view (lat/lng properties)'],
    ['settings','Settings & core plugins'],['help','Shortcuts & help']
  ].map(([id, title]) => ({ id, title }));
  function filterCommands(query) {
    const q = String(query || '').toLowerCase();
    return COMMANDS.filter(c => !q || c.title.toLowerCase().includes(q) || c.id.includes(q));
  }
  const SLASH_COMMANDS = [
    ['callout','> [!note] Title\n> '],['task','- [ ] '],['table','| A | B |\n|---|---|\n|  |  |\n'],
    ['code','```\n\n```\n'],['math','$$\n\n$$\n'],['mermaid','```mermaid\ngraph TD\n  A --> B\n```\n'],
    ['footnote','[^1]\n\n[^1]: '],['divider','\n---\n'],['highlight','==text=='],
    ['embed','![[]]'],['link','[[]]'],['tag','#']
  ].map(([id, insert]) => ({ id, insert }));
  function makeWorkspace(name, state) {
    return { name, open: [...(state.open || [])], current: state.current || '',
             theme: state.theme || 'dark', at: new Date().toISOString() };
  }
  function htmlToMarkdown(html) {
    const s2 = String(html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (m, l, t) => '\n' + '#'.repeat(Number(l)) + ' ' + t.replace(/<[^>]+>/g, '') + '\n')
      .replace(/<strong[^>]*>([\s\S]*?)<\/strong>|<b[^>]*>([\s\S]*?)<\/b>/gi, (m, a, b) => '**' + (a || b) + '**')
      .replace(/<em[^>]*>([\s\S]*?)<\/em>|<i[^>]*>([\s\S]*?)<\/i>/gi, (m, a, b) => '*' + (a || b) + '*')
      .replace(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
      .replace(/<img[^>]+src="([^"]+)"[^>]*>/gi, '![]($1)')
      .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
      .replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    return s2.replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }
  function csvToMarkdownTable(csv) {
    const rows = String(csv || '').trim().split('\n').map(r =>
      r.split(',').map(c => c.trim().replace(/^"|"$/g, '').replace(/\|/g, '\\|')));
    if (!rows.length || !rows[0].length) return '';
    return '| ' + rows[0].join(' | ') + ' |\n| ' + rows[0].map(() => '---').join(' | ') + ' |\n' +
      rows.slice(1).map(r => '| ' + r.join(' | ') + ' |').join('\n') + '\n';
  }
  function mapPoints(notes, index) {
    const pts = [];
    notes.forEach(n => {
      const props = (index.parsed.get(n.path) || {}).props || {};
      const lat = Number(props.lat ?? props.latitude), lng = Number(props.lng ?? props.lon ?? props.longitude);
      if (!isNaN(lat) && !isNaN(lng) && (props.lat !== undefined || props.latitude !== undefined))
        pts.push({ path: n.path, title: titleOf(n.path), lat, lng });
    });
    return pts;
  }
  function findReplace(content, find, replace, opts) {
    opts = opts || {};
    if (!find) return { content, count: 0 };
    let re;
    try { re = new RegExp(opts.regex ? find : find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g' + (opts.caseSensitive ? '' : 'i')); }
    catch (e) { return { content, count: 0, error: e.message }; }
    let count = 0;
    const out = String(content || '').replace(re, () => { count++; return replace; });
    return { content: out, count };
  }
  function textStats(text) {
    const words = wordCount(text);
    return { words, chars: String(text || '').length,
      sentences: (String(text || '').match(/[.!?]+/g) || []).length,
      readingMinutes: Math.max(1, Math.round(words / 200)) };
  }
  const CORE_PLUGINS = [
    'audio-recorder','backlinks','bases','bookmarks','canvas','command-palette','daily-notes',
    'file-explorer','file-recovery','footnotes','graph','note-composer','outgoing-links','outline',
    'page-preview','properties','publish','quick-switcher','random-note','search','slash-commands',
    'slides','sync-alternatives','tags','templates','unique-note','web-viewer','word-count','workspaces'
  ];

  return {
    esc, slugify, titleOf, folderOf, parseFrontmatter, stringifyProps,
    extractWikilinks, extractTags, extractHeadings, extractTasks, wordCount,
    buildIndex, localGraph, tokenize, buildSearchIndex, search,
    markdownToHtml, applyTemplate, dailyPath, renameInContent,
    baseQuery, canvasToJson, canvasFromJson, relatedNotes, extractiveSummary,
    crc32, zipWrite, zipList, validatePlugin, vaultStats,
    propertyType, propertySchema, setProperty, parseSearchQuery, searchOperators,
    extractRecurrence, nextDueDate, completeTaskLine, graphGroups, filterGraph,
    groupRows, coverOf, extractMediaLinks, pdfAnnotationNote, livePreviewBlocks,
    makeSnapshot, diffLines, snapshotDiff, publishHtml, clipToNote, bookmarkletCode,
    sanitizeCss, BUILTIN_PLUGINS, flashcardsFromNote, kanbanFromTasks,
    texToHtml, highlightCode, renderMermaid, extractFootnotes, extractBlockRefs,
    unlinkedMentions, tagTree, renameTag, propertiesView, evalFormula, baseSummaries, parseBaseFile,
    mergeNotes, splitNote, slidesFromNote, uniqueNotePath, toggleBookmark, COMMANDS, filterCommands,
    SLASH_COMMANDS, makeWorkspace, htmlToMarkdown, csvToMarkdownTable, mapPoints, findReplace, textStats, CORE_PLUGINS
  };
});
