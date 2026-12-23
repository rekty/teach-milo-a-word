[![Made with pollinations.ai](https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg)](https://pollinations.ai/?ref=badge)

# Teach Milo a Word

Teach Milo, a curious robot visitor, one word or phrase from your dialect. Milo asks questions, then tries the word in three everyday moments. You stamp each try **Spot on** or **Not quite** with a short note, and Milo tries again with your notes. When all three are spot on, Milo writes a diary page with your word.

Built for [Pollinations quest #24039](https://github.com/pollinations/pollinations/issues/24039).

## Live

https://rekty.github.io/teach-milo-a-word/

## How it works

- **Step 1, Teach:** write the word or phrase, what it means, when people say it, and an optional example sentence. No names, no recordings, no personal details are requested.
- **Step 2, Questions:** `openai/gpt-5.4-nano` on Pollinations plays Milo and asks 2 or 3 short questions so it can use the word correctly. It is a quest-credit model, not paid-only.
- **Step 3, Milo tries:** Milo writes three short tries in different everyday moments. The learner stamps each try and adds an optional correction for the ones marked Not quite. Milo then makes a fresh set of tries that follows the corrections.
- **Step 4, Diary:** Milo writes a three-line diary page using the word correctly. Stars show how many tries were marked Spot on.
- Prompt context is limited to the lesson, the learner's answers and the corrections, so Milo does not invent claims about the dialect.
- Visitors sign in with the [Pollinations Connect](https://github.com/pollinations/pollinations/blob/main/BRING_YOUR_OWN_POLLEN.md) drop-in (`@pollinations/ui` `connect.js`) and pay from their own balance. The app never asks for or stores an API key.
- Nothing is stored on a server or in the browser: no account, lesson, answer or correction. The page runs entirely in the browser with GitHub Pages as the only host and Pollinations as the only backend.

## Run locally

Static files. Serve the folder:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Files

```
index.html   layout, forms, and the Milo robot drawing
app.js       lesson state, prompts, JSON parsing, stamping
style.css    starry layout and responsive styles
```
