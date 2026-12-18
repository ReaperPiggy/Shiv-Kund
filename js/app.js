/* ShivDhara prototype.
   The "AI" here is simulated: a fixed crowd curve plus simple rules picks the slot.
   No model, no server. Bookings live in this browser's localStorage only. */
(() => {
  "use strict";

  // ---------- simulated data ----------
  const HOURS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];           // bath slots 6:00–18:30
  const BASE  = [22, 30, 42, 58, 74, 86, 90, 78, 58, 52, 60, 70, 55];        // typical crowd, % of capacity
  const WINDOWS = {
    early:     { label: "Early morning", from: 6,  to: 8  },
    morning:   { label: "Morning",       from: 8,  to: 12 },
    afternoon: { label: "Afternoon",     from: 12, to: 16 },
    evening:   { label: "Evening",       from: 16, to: 19 }
  };
  const NEEDS = { elderly: "Elderly", children: "Children", nostand: "No long standing", wheelchair: "Wheelchair" };
  const PRICE = 100, LOCKER = 50;
  const STORE = "shivdhara-proto-v1";

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i);
    return d;
  });
  const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;   // local date, not UTC
  const dayLabel = d => d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const dayFromKey = k => days.find(d => dayKey(d) === k) || days[0];

  const dayFactor = d => ({ 0: 1.2, 1: 1.45, 6: 1.15 }[d.getDay()] ?? 0.8);   // Sun, Mon (Shiva's day), Sat
  function crowd(d, hour, busyEvent) {
    let v = BASE[HOURS.indexOf(hour)] * dayFactor(d);
    if (busyEvent && hour >= 7 && hour < 12) v *= 1.7;
    return Math.min(100, Math.round(v));
  }
  const level = v => v < 45 ? "Quiet" : v < 75 ? "Busy" : "Very busy";

  const fmt = mins => { const h = Math.floor(mins / 60), m = mins % 60, ap = h < 12 ? "am" : "pm"; return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ap}`; };
  const short = mins => { const h = Math.floor(mins / 60), m = mins % 60; return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}`; };
  const slotsFor = (from, to) => { const s = []; for (let t = from * 60; t < to * 60; t += 30) if (t <= 18 * 60 + 30) s.push(t); return s; };
  const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  function isPast(d, t) {   // today: slots starting within the next hour are closed
    const now = new Date(); if (dayKey(d) !== dayKey(now)) return false;
    return t < now.getHours() * 60 + now.getMinutes() + 60;
  }
  function slotFull(d, t) { const v = crowd(d, Math.floor(t / 60)); return v > 70 && hash(dayKey(d) + t) % 3 === 0; }

  // the simulated planner
  function suggest(s) {
    const d = dayFromKey(s.date), w = WINDOWS[s.time];
    const careful = s.needs.has("elderly") || s.needs.has("nostand") || s.needs.has("wheelchair");
    const options = slotsFor(w.from, w.to).filter(t => !slotFull(d, t) && !isPast(d, t));
    if (!options.length) return null;
    const best = options.reduce((a, b) => crowd(d, Math.floor(b / 60)) < crowd(d, Math.floor(a / 60)) ? b : a);
    const peakHour = HOURS.reduce((a, b) => crowd(d, b) > crowd(d, a) ? b : a);
    const reason = [`quieter than ${fmt(peakHour * 60).replace(":00", "")}`];
    if (careful) reason.push("fewer steps via Gate 2", "bench near the kund");
    const conf = d.getDay() === 1 ? "Low" : (d.getDay() === 0 || d.getDay() === 6) ? "Medium" : "High";
    return { slot: best, arrive: best - 30, reason: reason.join(", "), confidence: conf, crowd: crowd(d, Math.floor(best / 60)) };
  }

  // ---------- state ----------
  const blank = () => ({ date: dayKey(days[1]), party: 2, needs: new Set(), time: "morning", plan: null,
                         pick: null, win: "morning", locker: true, via: "ai", pay: "upi", booking: null, busy: false, report: {}, moved: false });
  let S = load();
  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE));
      if (raw) { const s = Object.assign(blank(), raw); s.needs = new Set(raw.needs || []); if (!days.some(d => dayKey(d) === s.date)) s.date = dayKey(days[0]); return s; }
    } catch (e) { /* private mode or bad data: start fresh */ }
    return blank();
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify({ ...S, needs: [...S.needs] })); } catch (e) {} }

  // ---------- helpers ----------
  const $ = sel => document.querySelector(sel);
  const screen = $("#screen"), top = $("#top");
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const go = r => { location.hash = "#/" + r; };
  let toastT;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2600); }
  const chip = (on, attrs, text) => `<button type="button" class="chip" aria-pressed="${on}" ${attrs}>${esc(text)}</button>`;
  const total = () => S.party * PRICE + (S.locker ? LOCKER : 0);
  const icon = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;

  function bars(d, pickMins, busy) {
    return `<div class="bars" role="img" aria-label="Expected crowd by hour">${HOURS.map(h =>
      `<i style="height:${Math.max(8, crowd(d, h, busy))}%" class="${pickMins != null && Math.floor(pickMins / 60) === h ? "pick" : ""}"></i>`).join("")}</div>
      <div class="axis"><span>6 am</span><span>9</span><span>12</span><span>3 pm</span><span>6 pm</span></div>`;
  }

  function qr(text) {   // decorative token pattern, not a scannable QR code
    const n = 21, cell = 148 / n; let r = "", h = hash(text);
    const finder = (x, y) => `<rect x="${x * cell}" y="${y * cell}" width="${7 * cell}" height="${7 * cell}" fill="#1A1209"/><rect x="${(x + 1) * cell}" y="${(y + 1) * cell}" width="${5 * cell}" height="${5 * cell}" fill="#fff"/><rect x="${(x + 2) * cell}" y="${(y + 2) * cell}" width="${3 * cell}" height="${3 * cell}" fill="#1A1209"/>`;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if ((x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12)) continue;
      h = Math.imul(h ^ (x * 31 + y), 2654435761) >>> 0;
      if (h % 2) r += `<rect x="${x * cell}" y="${y * cell}" width="${cell}" height="${cell}" fill="#1A1209"/>`;
    }
    return `<svg class="qr" viewBox="0 0 148 148" role="img" aria-label="Token code ${esc(text)}">${r}${finder(0, 0)}${finder(14, 0)}${finder(0, 14)}</svg>`;
  }

  // ---------- screens ----------
  const views = {
    home() {
      return { title: `<div class="brandrow"><div><h2>ShivDhara</h2><small>Shiv Kund · Sohna</small></div></div>`, body: `
        <section class="hero">
          <h3>Plan a calm bath at Shiv Kund</h3>
          <p>Tell us who's coming. We'll suggest a quieter time and hold a bath slot.</p>
          <button class="btn" type="button" data-go="plan">Plan my visit</button>
        </section>
        <div class="card stack">
          <button class="tile" type="button" data-go="hours"><span class="ic">${icon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')}</span><span><b>Quiet hours</b><span>Staff timetable · book without AI</span></span></button>
          <button class="tile" type="button" data-go="visit"><span class="ic">${icon('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>')}</span><span><b>My visit</b><span>${S.booking ? esc(dayLabel(dayFromKey(S.booking.date)) + " · " + fmt(S.booking.slot)) : "No booking yet"}</span></span></button>
          <button class="tile" type="button" data-go="report"><span class="ic">${icon('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>')}</span><span><b>Report crowd</b><span>Help others pick a time</span></span></button>
        </div>
        <div class="card sand small"><b>Bath slot ₹${PRICE} a person · locker ₹${LOCKER}</b><br><span class="muted">Proposed prices for this concept. Listed hours 4 am–7 pm, to confirm with the temple.</span></div>` };
    },

    plan() {
      return { title: `<button class="back" type="button" data-go="home">‹ Home</button><h2>Plan my visit</h2>`, body: `
        <div class="card"><span class="label">Date</span><div class="chips">${days.map(d => chip(dayKey(d) === S.date, `data-date="${dayKey(d)}"`, dayLabel(d))).join("")}</div></div>
        <div class="card"><div class="row"><span><span class="label" style="margin:0">Party size</span>${S.party} ${S.party === 1 ? "person" : "people"}</span>
          <span class="stepper"><button type="button" data-party="-1" aria-label="One fewer person">−</button><output aria-live="polite">${S.party}</output><button type="button" data-party="1" aria-label="One more person">+</button></span></div></div>
        <div class="card"><span class="label">Needs · optional</span><div class="chips">${Object.entries(NEEDS).map(([k, v]) => chip(S.needs.has(k), `data-need="${k}"`, v)).join("")}</div>
          <p class="small muted" style="margin-top:8px">Only used to pick a slot with fewer steps and less standing. Deleted after your visit.</p></div>
        <div class="card"><span class="label">Preferred time</span><div class="chips">${Object.entries(WINDOWS).map(([k, w]) => chip(S.time === k, `data-time="${k}"`, w.label)).join("")}</div></div>
        <div class="spacer"></div>
        <button class="btn" type="button" data-action="suggest">Suggest a plan</button>` };
    },

    result() {
      const p = S.plan, d = dayFromKey(S.date);
      if (!p) return { title: `<button class="back" type="button" data-go="plan">‹ Inputs</button><h2>No open slots</h2>`, body: `
        <div class="card">No open slots are left in that time. Try another time of day or another date.</div>
        <button class="btn" type="button" data-go="plan">Change inputs</button>` };
      return { title: `<button class="back" type="button" data-go="plan">‹ Inputs</button><h2>Your plan</h2>`, body: `
        <span class="ai">Simulated suggestion · not a real AI</span>
        <div class="card"><span class="label">Suggested arrival</span><div class="big">${fmt(p.arrive)}</div>
          <div style="margin-top:4px">Bath slot ${short(p.slot)}–${short(p.slot + 30)} · ${esc(dayLabel(d))}</div>
          <div class="why"><b>Why:</b> ${esc(p.reason)}.</div>
          <div style="margin-top:8px"><span class="conf">${p.confidence} confidence</span></div></div>
        <div class="card"><span class="label">Expected crowd · ${esc(dayLabel(d))}</span>${bars(d, p.slot)}</div>
        <div class="card tint small">A forecast, not a promise. You can change anything, or pick a slot yourself.</div>
        <div class="stack"><button class="btn" type="button" data-action="takeplan">Book this plan</button>
          <button class="btn soft" type="button" data-action="manual">Pick a slot myself</button></div>` };
    },

    slot() {
      const d = dayFromKey(S.date), w = WINDOWS[S.win];
      const list = slotsFor(w.from, w.to);
      return { title: `<button class="back" type="button" data-go="${S.via === "ai" ? "result" : "hours"}">‹ ${S.via === "ai" ? "Plan" : "Quiet hours"}</button><h2>Bath slot</h2>`, body: `
        <div class="card"><span class="label">${esc(dayLabel(d))} · 30-minute slots</span>
          <div class="chips" style="margin-bottom:10px">${Object.entries(WINDOWS).map(([k, x]) => chip(S.win === k, `data-win="${k}"`, x.label)).join("")}</div>
          <div class="slots">${list.map(t => { const past = isPast(d, t), full = !past && slotFull(d, t), v = crowd(d, Math.floor(t / 60)), tag = past ? "Closed" : full ? "Full" : level(v);
            return `<button type="button" class="slot" data-slot="${t}" aria-pressed="${S.pick === t}" ${past || full ? "disabled" : ""} aria-label="${fmt(t)}, ${tag}">${short(t)}<small>${tag}</small></button>`; }).join("")}</div></div>
        <div class="card">
          <div class="row"><span>Bath · ${S.party} × ₹${PRICE}</span><b>₹${S.party * PRICE}</b></div>
          <div class="row"><span>Locker at Gate 2 · ₹${LOCKER}</span><button type="button" class="switch" role="switch" aria-checked="${S.locker}" aria-label="Add a locker" data-action="locker"></button></div>
          <div class="row"><b>Total</b><b>₹${total()}</b></div></div>
        <p class="small muted">Free to change until 1 hour before your slot.</p>
        <div class="spacer"></div>
        <button class="btn" type="button" data-go="pay" ${S.pick == null ? "disabled" : ""}>${S.pick == null ? "Pick a slot" : `Review and pay ₹${total()}`}</button>` };
    },

    pay() {
      if (S.pick == null) { go("slot"); return views.slot(); }
      const d = dayFromKey(S.date);
      return { title: `<button class="back" type="button" data-go="slot">‹ Bath slot</button><h2>Review and pay</h2>`, body: `
        <div class="card"><div class="row"><span class="muted">Date</span><b>${esc(dayLabel(d))}</b></div>
          <div class="row"><span class="muted">Bath slot</span><b>${short(S.pick)}–${short(S.pick + 30)}</b></div>
          <div class="row"><span class="muted">People</span><b>${S.party}</b></div>
          <div class="row"><span class="muted">Locker</span><b>${S.locker ? "Yes · Gate 2" : "No"}</b></div>
          <div class="row"><span class="muted">Total</span><b>₹${total()}</b></div></div>
        <div class="card"><span class="label">Pay with</span><div class="chips">${chip(S.pay === "upi", 'data-pay="upi"', "UPI")}${chip(S.pay === "counter", 'data-pay="counter"', "Pay at the counter")}</div></div>
        <div class="card tint small">Test payment. No money is charged in this prototype.</div>
        <div class="spacer"></div>
        <button class="btn" type="button" data-action="confirm">${S.pay === "upi" ? `Pay ₹${total()} (test)` : "Confirm booking"}</button>` };
    },

    token() {
      const b = S.booking; if (!b) { go("home"); return views.home(); }
      const d = dayFromKey(b.date);
      return { title: `<button class="back" type="button" data-go="home">‹ Home</button><h2>You're booked</h2>`, body: `
        <div class="card center"><div class="tick" aria-hidden="true">✓</div><b>Bath slot confirmed</b>
          <p class="small muted">${esc(b.id)} · ${b.paid ? "Paid ₹" + b.total + " (test)" : "Pay ₹" + b.total + " at the counter"}</p>${qr(b.id)}
          <p class="small muted" style="margin-top:8px">Show this at the gate${b.locker ? ` and at locker ${b.lockerNo}` : ""}.</p></div>
        <div class="card"><div class="row"><span class="muted">Arrive by</span><b>${fmt(b.slot - 30)}</b></div>
          <div class="row"><span class="muted">Bath slot</span><b>${esc(dayLabel(d))} · ${short(b.slot)}–${short(b.slot + 30)}</b></div>
          <div class="row"><span class="muted">Entry</span><b>Gate 2</b></div></div>
        <button class="btn outline" type="button" data-go="visit">Go to My visit</button>` };
    },

    visit() {
      const b = S.booking;
      if (!b) return { title: `<h2>My visit</h2>`, body: `
        <div class="card center" style="padding:28px 16px"><b>No visit booked yet</b><p class="small muted" style="margin:6px 0 14px">Plan with a suggested time, or pick from the quiet hours.</p>
          <div class="stack"><button class="btn" type="button" data-go="plan">Plan my visit</button><button class="btn soft" type="button" data-go="hours">See quiet hours</button></div></div>` };
      const d = dayFromKey(b.date);
      return { title: `<h2>My visit</h2>`, body: `
        ${S.moved ? `<div class="ok" role="status">Moved to ${fmt(b.slot)} at no charge${b.locker ? ". Your locker moved too" : ""}.</div>` : ""}
        <div class="card"><span class="label">${esc(dayLabel(d))}</span><div class="big">${short(b.slot)}–${short(b.slot + 30)}</div>
          <p class="small muted" style="margin-top:4px">${b.party} ${b.party === 1 ? "person" : "people"} · ${b.locker ? "locker " + b.lockerNo : "no locker"} · ${esc(b.id)}</p></div>
        <div class="card"><span class="label">Expected crowd${S.busy ? " · updated from reports" : ""}</span>${bars(d, b.slot, S.busy)}</div>
        <div class="card"><div class="row"><span><b>Simulate a busy day</b><br><span class="small muted">Demo: a local event fills the morning</span></span>
          <button type="button" class="switch" role="switch" aria-checked="${S.busy}" aria-label="Simulate a busy day" data-action="busy"></button></div></div>
        <div class="stack"><button class="btn" type="button" data-go="token">Show token</button>
          <button class="btn soft" type="button" data-action="cancel">Cancel booking</button></div>` };
    },

    alert() {
      const b = S.booking; if (!b) { go("visit"); return views.visit(); }
      const d = dayFromKey(b.date), next = nextQuiet(d, b.slot);
      return { title: `<button class="back" type="button" data-go="visit">‹ My visit</button><h2>Today</h2>`, body: `
        <div class="alert" role="alert"><b>Much busier than forecast</b><p>Staff report a local event at Shiv Kund. Expect a long wait at ${fmt(b.slot)}.</p></div>
        ${next != null ? `<button class="btn" type="button" data-action="move" data-to="${next}">Move to next quiet slot · ${fmt(next)}</button>` : ""}
        <button class="btn outline" type="button" data-go="report">Report crowd</button>
        <button class="btn soft" type="button" data-action="call">Call help desk</button>
        ${next != null ? `<div class="card small"><b>Why ${fmt(next)}:</b> the crowd is expected to ease by then. Moving is free${b.locker ? "; your locker moves too" : ""}.</div>` : ""}
        <div class="spacer"></div>
        <span class="ai outline">Simulated · reports are scripted</span>` };
    },

    hours() {
      const d = dayFromKey(S.date), mon = d.getDay() === 1;
      const rows = mon ? [["All day", "Very busy"]] : [["6:00–9:00", "Quiet"], ["9:00–1:00", "Busy"], ["1:00–4:00", "Quiet"], ["4:00–7:00", "Busy"]];
      return { title: `<button class="back" type="button" data-go="home">‹ Home</button><h2>Quiet hours</h2>`, body: `
        <div class="card small">Set every week by temple staff. The same chart is on the board at the gate. No AI.</div>
        <div class="card"><span class="label">Day</span><div class="chips">${days.map(x => chip(dayKey(x) === S.date, `data-date="${dayKey(x)}"`, dayLabel(x))).join("")}</div></div>
        <div class="card tt"><span class="label">${esc(dayLabel(d))}</span>${rows.map(([t, l]) => `<div class="row"><span>${t}</span>${l === "Quiet" ? `<b>${l}</b>` : `<span class="busy">${l}</span>`}</div>`).join("")}</div>
        <div class="spacer"></div>
        <div class="stack"><button class="btn" type="button" data-action="bookquiet">Book a quiet slot</button>
          <button class="btn soft" type="button" data-action="counter">Get a token at the counter</button></div>` };
    },

    report() {
      const r = S.report;
      return { title: `<h2>Report crowd</h2>`, body: `
        <div class="card"><span class="label">How busy is it now?</span><div class="chips">${["Quiet", "Busy", "Very busy"].map(x => chip(r.level === x, `data-level="${x}"`, x)).join("")}</div></div>
        <div class="card"><span class="label">Where?</span><div class="chips">${["Bathing kund", "Lockers", "Waiting area", "Parking"].map(x => chip(r.where === x, `data-where="${x}"`, x)).join("")}</div></div>
        <div class="card"><label class="label" for="note">Note · optional</label><textarea id="note" placeholder="For example: queue up to the gate">${esc(r.note || "")}</textarea></div>
        <p class="small muted">No name or location is sent. Staff see the count, not who reported.</p>
        <div class="spacer"></div>
        <button class="btn" type="button" data-action="sendreport" ${r.level ? "" : "disabled"}>Send report</button>` };
    }
  };

  function nextQuiet(d, from) {   // earliest free slot after the event clears (noon) that is not busy
    const start = Math.max(from + 60, 12 * 60);
    const later = slotsFor(Math.floor(start / 60), 19).filter(t => t >= start && !slotFull(d, t) && !isPast(d, t));
    if (!later.length) return null;
    return later.find(t => crowd(d, Math.floor(t / 60), true) < 75) ?? later[0];
  }

  // ---------- render + routing ----------
  const TAB = { home: "home", plan: "plan", result: "plan", slot: "plan", pay: "plan", token: "visit", visit: "visit", alert: "visit", hours: "home", report: "report" };
  function render(focus) {
    const route = (location.hash.replace(/^#\/?/, "") || "home");
    const view = views[route] ? route : "home";
    const v = views[view]();
    top.innerHTML = v.title; screen.innerHTML = v.body;
    document.querySelectorAll(".tabs button").forEach(b => b.toggleAttribute("aria-current", false));
    const t = document.querySelector(`.tabs [data-go="${TAB[view]}"]`); if (t) t.setAttribute("aria-current", "page");
    document.title = `${top.querySelector("h2")?.textContent || "ShivDhara"} · ShivDhara prototype`;
    if (focus) { screen.scrollTop = 0; screen.focus({ preventScroll: true }); }
    save();
  }
  window.addEventListener("hashchange", () => render(true));

  // ---------- interactions ----------
  document.addEventListener("click", e => {
    const el = e.target.closest("button"); if (!el) return;
    const ds = el.dataset;
    if (ds.go) return go(ds.go);
    if (ds.date) { S.date = ds.date; S.pick = null; return render(); }
    if (ds.party) { S.party = Math.min(12, Math.max(1, S.party + +ds.party)); return render(); }
    if (ds.need) { S.needs.has(ds.need) ? S.needs.delete(ds.need) : S.needs.add(ds.need); return render(); }
    if (ds.time) { S.time = ds.time; return render(); }
    if (ds.win) { S.win = ds.win; return render(); }
    if (ds.slot) { S.pick = +ds.slot; return render(); }
    if (ds.pay) { S.pay = ds.pay; return render(); }
    if (ds.level) { S.report.level = ds.level; return render(); }
    if (ds.where) { S.report.where = S.report.where === ds.where ? null : ds.where; return render(); }
    switch (ds.action) {
      case "suggest": S.plan = suggest(S); S.via = "ai"; return go("result");
      case "takeplan": S.pick = S.plan.slot; S.win = S.time; return go("slot");
      case "manual": S.pick = null; S.win = S.time; S.via = "ai"; return go("slot");
      case "locker": S.locker = !S.locker; return render();
      case "confirm": {
        const id = "SD-" + (hash(S.date + S.pick + Date.now()) % 90000 + 10000);
        S.booking = { id, date: S.date, slot: S.pick, party: S.party, locker: S.locker, lockerNo: 10 + hash(id) % 40, total: total(), paid: S.pay === "upi", via: S.via };
        S.busy = false; S.moved = false; S.needs.clear();   // access needs are not kept after booking
        return go("token");
      }
      case "busy": S.busy = !S.busy; S.moved = false; if (S.busy) return go("alert"); return render();
      case "move": S.booking.slot = +ds.to; S.moved = true; toast(`Moved to ${fmt(+ds.to)} · no charge`); return go("visit");
      case "call": return toast("Prototype: this would call the Shiv Kund help desk.");
      case "cancel": if (confirm("Cancel this booking? This prototype refunds test payments instantly.")) { S.booking = null; S.busy = false; S.moved = false; toast("Booking cancelled"); render(); } return;
      case "bookquiet": {
        const d = dayFromKey(S.date);
        if (d.getDay() === 1) return toast("Monday is very busy all day. Try another day.");
        S.via = "timetable"; S.win = "early"; S.pick = null; return go("slot");
      }
      case "counter": return toast("At the gate counter: a paper token for the next free slot.");
      case "sendreport": {
        S.report.note = $("#note")?.value || "";
        const busy = S.report.level !== "Quiet";
        S.report = {}; toast("Thanks. Staff can see your report.");
        if (busy && S.booking) { S.busy = true; return go("alert"); }
        return go("home");
      }
      case "reset": localStorage.removeItem(STORE); S = blank(); toast("Prototype reset"); return go("home");
    }
  });
  document.addEventListener("input", e => { if (e.target.id === "note") S.report.note = e.target.value; });

  // live clock in the status bar
  const clock = $("#clock");
  const tick = () => { const n = new Date(); clock.textContent = `${((n.getHours() + 11) % 12) + 1}:${String(n.getMinutes()).padStart(2, "0")}`; };
  tick(); setInterval(tick, 30000);

  if (!location.hash) location.replace("#/home");
  render(false);
})();
