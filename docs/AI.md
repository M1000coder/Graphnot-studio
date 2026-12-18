# AI assistant (optional, free)

## Local mode — no key, no network
- **Extractive summary**: highest-information sentences from the note itself.
- **Related notes**: shared tags, links and vocabulary.
- **Suggest links**: note titles mentioned in the text but not yet wikilinked. One click inserts `[[Title]]`.

## Free endpoint mode
Connect any OpenAI-compatible chat endpoint you control:
- **OpenRouter** free models (`openrouter/free`, `:free` suffix) — free tier, your key.
- **Ollama** local (`http://localhost:11434/v1/chat/completions`) — fully offline, no key.
- **FreeLLMAPI** local router — your setup, your keys.

Rules: the key lives in memory only, is cleared after each call, and is never stored or exported. Only the current note (max 8,000 chars) is sent, only when you press the button. Check the provider's terms/quotas — free tiers change.
