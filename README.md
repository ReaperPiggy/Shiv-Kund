# ShivDhara: Shiv Kund visit planner (prototype)

A clickable, low-fidelity prototype for **ShivDhara**, a visit planner for the Shiv Kund hot spring temple in Sohna, Haryana. Built for the TIED End-Term (ADUX303) by Nikhil Sharma, B.Des (UX/UI), Semester 5.

Visitors pick a calm time, book a 30-minute bath slot (₹100 a person) with an optional locker (₹50), and get help when the day turns out busier than forecast. A non-AI quiet-hours timetable sits beside the AI planner.

> **Prototype only.** The "AI" is simulated with fixed rules and a fixed crowd curve; no model is trained or called. Payments are test-only. Bookings are kept only in your browser's local storage. Prices are concept prices, not current fees.

## Flows

| Flow | Path |
|---|---|
| 1. Plan with the AI and book | Home → Plan my visit → Your plan → Bath slot → Review and pay → Token |
| 2. Forecast wrong on the day | My visit → *Simulate a busy day* → alert → Move to next quiet slot |
| 3. Book without AI | Home → Quiet hours → Book a quiet slot → Bath slot → Pay → Token |
| Report crowd | Report tab → level + area → Send report |

## Run it

No build step and no dependencies. It is plain HTML, CSS and JavaScript.

- Open `index.html` in a browser, or
- serve the folder: `npx http-server . -p 5190` and open http://localhost:5190

## Put it on GitHub Pages

1. Create an empty repository on GitHub, for example `shivdhara-prototype`.
2. From this folder (it is already a git repository on `main`):
   ```
   git add .
   git commit -m "ShivDhara prototype"
   git branch -M main
   git remote add origin https://github.com/<your-username>/shivdhara-prototype.git
   git push -u origin main
   ```
3. On GitHub: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / root → Save**.
4. After a minute the prototype is live at `https://<your-username>.github.io/shivdhara-prototype/`.

## Files

```
index.html      page shell, phone frame, tab bar
css/style.css   black-and-white iOS-style UI
js/app.js       screens, routing (#/home, #/plan …), simulated planner, local storage
```

## How the simulated planner works

`js/app.js` holds a typical crowd curve by hour (6 am–6:30 pm) that is scaled up for weekends and Mondays. For the chosen date and time of day it picks the free slot with the lowest expected crowd, adds a one-line reason ("quieter than 12 pm, fewer steps via Gate 2") and a confidence label (lower on Mondays and weekends). Access needs only change the reason and are cleared once a booking is made.

## Accessibility notes

- Every control is a real `<button>` with a visible label; tap targets are at least 36–50 px.
- Selected chips and slots use `aria-pressed`; the locker and busy-day toggles are `role="switch"`.
- Alerts use `role="alert"` and confirmations use a polite live region.
- Reduced-motion users get no transitions.
