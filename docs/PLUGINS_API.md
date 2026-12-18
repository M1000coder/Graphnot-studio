# Extensions API (safe by design)

## Declarative extensions
Install via **🧩 Extensions** with a JSON manifest. Allowed actions only — arbitrary code is refused:

```json
{
  "id": "my-extension",
  "name": "My Extension",
  "commands": [
    { "title": "Insert meeting template", "action": "insert-template",
      "template": "## Meeting {{date}}\n- [ ] Follow up\n" },
    { "title": "Open graph", "action": "graph" },
    { "title": "Today", "action": "daily-note" },
    { "title": "Find projects", "action": "search", "query": "#project" },
    { "title": "Open welcome", "action": "open-note", "note": "Welcome.md" }
  ]
}
```

Validation: id = lowercase/digits/dashes, name required, every command needs a title and an allowed action, `code` fields are rejected.

## Developer API
For your own trusted scripts (browser console or your own page):

```js
GraphNote.listNotes()            // -> [paths]
GraphNote.getNote('Welcome.md')  // -> markdown
GraphNote.createNote('Ideas/New idea')
GraphNote.openNote('Welcome.md')
GraphNote.search('graph')        // -> ranked hits
GraphNote.graph()                // -> {nodes, edges}
GraphNote.registerExtension(manifest)
```

## Why declarative?
A notes vault is personal. Extensions that cannot run arbitrary code cannot exfiltrate it. Power users who want code can fork this MIT repo and build exactly what they need.


## Built-in plugins (24)

Daily notes, graph, canvas, bases, tasks, calendar, templates, outline, backlinks, search operators, history, publish, clipper, word count, random note, pomodoro, kanban, mind map, flashcards, sketch cards, audio, PDF annotations, properties, themes/CSS. Declarative extension actions also accept: canvas, bases, tasks, history, publish, clipper, word-count, random-note, outline, backlinks, calendar, pomodoro, kanban, mindmap, flashcards, excalidraw-lite.
