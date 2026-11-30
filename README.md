# Shiv Kund test app

Mobile-first booking and usability-test app for Shiv Kund, Sohna. Black and white, English and Hindi, no build step.

## Run
```bash
npm run dev        # serves http://localhost:3000
```
Or open `index.html` directly (fonts need internet).

## Deploy (static, no config)
- **GitHub Pages:** push, then Settings > Pages > Deploy from branch > `/ (root)`.
- **Netlify / Vercel:** import the repo, framework "Other", no build command, output directory `.`.

## Files
| File | Purpose |
|---|---|
| `index.html` | Shell, fonts, meta |
| `styles.css` | Tokens, layout, components. Later rules override earlier ones, merge them when you refactor |
| `app.js` | Strings (EN/HI), state `S`, actions `A`, views, `R()` render |

## How it works
- **State:** `S`. **Actions:** `A.*`. Views return HTML strings. `R()` re-renders everything.
- **Language:** `T.en` / `T.hi`, switch with the EN / हिं select. Add a key to both.
- **Layout:** under 768 px = bottom tabs and 3-step booking (`bookM`). 768 px and up = top bar. 1024 px and up = booking summary panel.
- **Test mode:** menu > Test mode. Timers, error counts, SUS (EN/HI), notes, JSON export. Data stays in the browser, export after each session.
- **Simulated:** payments, slot availability and the "AI" planner are rules, not real services. Prices, hours, phone, email are sample data.

## Before real use
1. Confirm hours, prices, parking and event dates with the temple.
2. Have a Hindi speaker review the text.
3. Replace sample reviews and the placeholder phone and email.
4. Contact, subscribe and report forms do not send anything yet. Add a backend (for example a form service or serverless function).

## Credits
Fonts: Inter and Noto Sans Devanagari (Google Fonts, SIL Open Font License).
