// Swipe Inspo client. No framework; all text goes through textContent (scraped data is untrusted).
const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const safeUrl = (u) => (/^https?:\/\//i.test(u) ? u : "#");

const state = {
  lang: localStorage.getItem("lang") || "all",
  topic: localStorage.getItem("topic") || "",
  queue: [], // cards waiting to be shown
  seen: new Set(),
  loading: false,
  library: [],
  libTag: "",
};

async function api(path, opts = {}) {
  const res = await fetch(path, { credentials: "same-origin", headers: { "Content-Type": "application/json" }, ...opts });
  if (res.status === 401) {
    show("login");
    throw new Error("unauthorized");
  }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.json();
}

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 1800);
}

function show(view) {
  for (const v of ["login", "swipe", "library", "stats"]) $(`#${v}`).hidden = v !== view;
  $("#nav").hidden = view === "login";
  document.querySelectorAll("#nav button").forEach((b) => b.toggleAttribute("aria-current", b.dataset.view === view));
  if (view === "library") loadLibrary();
  if (view === "stats") loadStats();
  if (view === "swipe" && !state.queue.length) loadFeed();
}

// ---------- offline swipe queue ----------
const pending = JSON.parse(localStorage.getItem("pending") || "[]");
const savePending = () => localStorage.setItem("pending", JSON.stringify(pending));
async function flush() {
  while (pending.length) {
    try {
      await api("/api/swipe", { method: "POST", body: JSON.stringify(pending[0]) });
      pending.shift();
      savePending();
    } catch (e) {
      if (e.message === "unauthorized") return;
      if (navigator.onLine) { pending.shift(); savePending(); } // server rejected it; drop
      else return;
    }
  }
}
addEventListener("online", flush);

// ---------- feed ----------
const ago = (ts) => {
  const h = Math.max(1, Math.round((Date.now() - ts) / 3.6e6));
  return h < 48 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
};
const srcLabel = (s) => (s.startsWith("rss:") ? s.slice(4) : { hackernews: "Hacker News", github: "GitHub", devto: "DEV", lobsters: "Lobsters", reddit: "Reddit" }[s] || s);

async function loadFeed() {
  if (state.loading) return;
  state.loading = true;
  try {
    const exclude = [...state.queue.map((c) => c.id), ...pending.map((p) => p.id)].join(",");
    const data = await api(`/api/feed?limit=20&lang=${state.lang}&tag=${state.topic}&exclude=${exclude}`);
    for (const it of data.items) if (!state.seen.has(it.id)) { state.seen.add(it.id); state.queue.push(it); }
    $("#remaining").textContent = data.remaining ? `${data.remaining} new` : "";
    render();
  } catch (e) {
    if (e.message !== "unauthorized") toast(`Couldn't load: ${e.message}`);
  } finally {
    state.loading = false;
  }
}

function cardFor(it) {
  const c = el("article", "card");
  c.dataset.id = it.id;
  const meta = el("div", "meta");
  meta.append(el("span", "src", srcLabel(it.source)), el("span", null, it.lang === "de" ? "🇩🇪" : "🇬🇧"), el("span", null, ago(it.published_at)));
  if (it.popularity) meta.append(el("span", null, `▲ ${it.popularity}`));
  if (it.author) meta.append(el("span", null, it.author));
  const rel = el("div", "relevance");
  rel.title = "Buildability";
  const bar = el("i");
  bar.style.width = `${Math.round(it.relevance * 100)}%`;
  rel.append(bar);
  const tags = el("div", "tags");
  for (const t of it.tags) tags.append(el("span", "tag", t));
  const open = el("a", "open", "Open source ↗");
  open.href = safeUrl(it.url);
  open.target = "_blank";
  open.rel = "noopener noreferrer";
  c.append(meta, el("h2", null, it.title), rel, el("p", "summary", it.summary || "No description."), tags, open,
    el("div", "stamp keep", "KEEP"), el("div", "stamp discard", "NOPE"), el("div", "stamp super", "BUILD THIS"));
  attachDrag(c);
  return c;
}

function render() {
  const stack = $("#stack");
  const shown = state.queue.slice(0, 3);
  stack.replaceChildren(...shown.map(cardFor)); // top card first; z-index keeps it on top
  [...stack.children].forEach((c, i) => (c.style.zIndex = String(10 - i)));
  $("#empty").hidden = state.queue.length > 0;
  if (state.queue.length < 5) loadFeed();
}

function decide(decision) {
  const it = state.queue[0];
  if (!it) return;
  const card = $("#stack .card");
  const dx = decision === "keep" ? 1 : decision === "discard" ? -1 : 0;
  if (card) {
    card.style.transform = `translate(${dx * 600}px, ${decision === "super" ? -800 : 40}px) rotate(${dx * 25}deg)`;
    card.style.opacity = "0";
  }
  state.queue.shift();
  pending.push({ id: it.id, decision });
  savePending();
  flush();
  if (decision !== "discard") bumpLibCount(1);
  setTimeout(render, 180);
}

async function undo() {
  try {
    await flush();
    const { item } = await api("/api/undo", { method: "POST" });
    if (!item) return toast("Nothing to undo");
    state.queue = [item, ...state.queue.filter((q) => q.id !== item.id)];
    render();
    refreshLibCount();
  } catch (e) {
    if (e.message !== "unauthorized") toast(e.message);
  }
}

function attachDrag(card) {
  let sx = 0, sy = 0, dx = 0, dy = 0, t0 = 0, active = false;
  const stamps = () => card.querySelectorAll(".stamp");
  card.addEventListener("pointerdown", (e) => {
    if (e.target.closest("a") || card !== $("#stack .card")) return;
    active = true; sx = e.clientX; sy = e.clientY; dx = dy = 0; t0 = performance.now();
    card.setPointerCapture(e.pointerId);
    card.classList.add("dragging");
  });
  card.addEventListener("pointermove", (e) => {
    if (!active) return;
    dx = e.clientX - sx; dy = e.clientY - sy;
    card.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 18}deg)`;
    const [k, d, s] = stamps();
    k.style.opacity = String(Math.max(0, Math.min(1, dx / 100)));
    d.style.opacity = String(Math.max(0, Math.min(1, -dx / 100)));
    s.style.opacity = String(Math.max(0, Math.min(1, (-dy - Math.abs(dx)) / 100)));
  });
  const end = () => {
    if (!active) return;
    active = false;
    card.classList.remove("dragging");
    const v = Math.abs(dx) / Math.max(1, performance.now() - t0);
    if (-dy > 120 && -dy > Math.abs(dx)) return decide("super");
    if (dx > 110 || (dx > 40 && v > 0.6)) return decide("keep");
    if (dx < -110 || (dx < -40 && v > 0.6)) return decide("discard");
    card.style.transform = "";
    stamps().forEach((s) => (s.style.opacity = "0"));
  };
  card.addEventListener("pointerup", end);
  card.addEventListener("pointercancel", end);
}

// ---------- library ----------
function bumpLibCount(n) {
  const b = $("#lib-count");
  b.textContent = String((Number(b.textContent) || 0) + n);
}
async function refreshLibCount() {
  try { $("#lib-count").textContent = String((await api("/api/library")).items.length || ""); } catch {}
}

async function loadLibrary() {
  await flush();
  try {
    state.library = (await api("/api/library")).items;
    $("#lib-count").textContent = String(state.library.length || "");
    renderLibrary();
  } catch (e) {
    if (e.message !== "unauthorized") toast(e.message);
  }
}

function renderLibrary() {
  const q = $("#lib-search").value.trim().toLowerCase();
  const status = $("#lib-status").value;
  const counts = new Map();
  for (const it of state.library) for (const t of it.tags) counts.set(t, (counts.get(t) || 0) + 1);
  const tagBar = $("#lib-tags");
  tagBar.replaceChildren(...[...counts].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t, n]) => {
    const b = el("button", "chip", `${t} ${n}`);
    b.setAttribute("aria-pressed", String(state.libTag === t));
    b.onclick = () => { state.libTag = state.libTag === t ? "" : t; renderLibrary(); };
    return b;
  }));
  const items = state.library.filter((it) =>
    (!status || it.status === status) &&
    (!state.libTag || it.tags.includes(state.libTag)) &&
    (!q || `${it.title} ${it.summary} ${it.note}`.toLowerCase().includes(q)));
  const list = $("#lib-list");
  if (!items.length) return list.replaceChildren(el("li", "muted", state.library.length ? "No matches." : "Swipe right on ideas to collect them here."));
  list.replaceChildren(...items.map((it) => {
    const li = el("li");
    const a = el("a", "title", `${it.decision === "super" ? "★ " : ""}${it.title}`);
    a.href = safeUrl(it.url); a.target = "_blank"; a.rel = "noopener noreferrer";
    const meta = el("div", "row");
    const info = el("span", "muted", `${srcLabel(it.source)} · ${it.tags.slice(0, 4).join(", ")}`);
    const sel = el("select");
    for (const s of ["idea", "started", "built"]) { const o = el("option", null, s); o.value = s; sel.append(o); }
    sel.value = it.status;
    sel.onchange = () => patch(it, { status: sel.value });
    meta.append(info, sel);
    const note = el("textarea");
    note.placeholder = "Your take: what would you build?";
    note.value = it.note;
    let t;
    note.oninput = () => { clearTimeout(t); t = setTimeout(() => patch(it, { note: note.value }), 600); };
    const rm = el("button", "remove", "Remove");
    rm.onclick = async () => {
      await api(`/api/library/${it.id}`, { method: "DELETE" });
      state.library = state.library.filter((x) => x.id !== it.id);
      $("#lib-count").textContent = String(state.library.length || "");
      renderLibrary();
    };
    const sum = el("div", "muted", it.summary);
    li.append(a, meta, sum, note, rm);
    return li;
  }));
}

async function patch(it, body) {
  try {
    await api(`/api/library/${it.id}`, { method: "PATCH", body: JSON.stringify(body) });
    Object.assign(it, body);
  } catch (e) { toast(e.message); }
}

// ---------- stats ----------
async function loadStats() {
  try {
    const s = await api("/api/stats");
    const n = (d) => s.counts.find((c) => c.decision === d)?.n || 0;
    const body = $("#stats-body");
    const kpis = el("div", "kpis");
    for (const [label, v] of [["kept", n("keep") + n("super")], ["build this", n("super")], ["discarded", n("discard")]]) {
      const k = el("div", "kpi"); k.append(el("b", null, String(v)), el("span", null, label)); kpis.append(k);
    }
    const bars = (title, rows, key, valFn) => {
      const wrap = el("div"); wrap.append(el("h3", null, title));
      const max = Math.max(1, ...rows.map(valFn));
      for (const r of rows) {
        const row = el("div", "barrow"), tr = el("div", "track"), i = el("i");
        i.style.width = `${(Math.max(0, valFn(r)) / max) * 100}%`; tr.append(i);
        row.append(el("span", null, r[key]), tr, el("span", "muted", String(Math.round(valFn(r) * 10) / 10)));
        wrap.append(row);
      }
      if (!rows.length) wrap.append(el("p", "muted", "Swipe a few cards first."));
      return wrap;
    };
    const runs = el("div", "runs");
    runs.append(el("h3", null, `Fetching (${s.unswiped} unswiped in queue)`));
    for (const r of s.runs) runs.append(el("div", null, `${new Date(r.started_at).toLocaleString()}: ${Object.entries(r.stats).map(([k, v]) => `${k} ${v}`).join(", ")}`));
    body.replaceChildren(kpis, bars("Kept by source", s.bySource, "source", (r) => r.kept), bars("Your top tags", s.topTags.filter((t) => t.score > 0), "tag", (r) => r.score), runs);
  } catch (e) {
    if (e.message !== "unauthorized") toast(e.message);
  }
}

// ---------- wiring ----------
$("#login-form").onsubmit = async (e) => {
  e.preventDefault();
  $("#login-error").textContent = "";
  try {
    await api("/api/login", { method: "POST", body: JSON.stringify({ password: $("#password").value }) });
    $("#password").value = "";
    start();
  } catch (err) {
    $("#login-error").textContent = err.message === "unauthorized" ? "Wrong password" : err.message;
  }
};
$("#logout").onclick = async () => { await api("/api/logout", { method: "POST" }); show("login"); };
document.querySelectorAll("#nav button").forEach((b) => (b.onclick = () => show(b.dataset.view)));
document.querySelectorAll("#topics .chip").forEach((b) => {
  b.setAttribute("aria-pressed", String(b.dataset.tag === state.topic));
  b.onclick = () => {
    state.topic = b.dataset.tag;
    localStorage.setItem("topic", state.topic);
    document.querySelectorAll("#topics .chip").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    state.queue = []; state.seen.clear(); render();
  };
});
document.querySelectorAll(".bar .chip").forEach((b) => {
  b.setAttribute("aria-pressed", String(b.dataset.lang === state.lang));
  b.onclick = () => {
    state.lang = b.dataset.lang;
    localStorage.setItem("lang", state.lang);
    document.querySelectorAll(".bar .chip").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    state.queue = []; state.seen.clear(); render();
  };
});
$("#btn-keep").onclick = () => decide("keep");
$("#btn-discard").onclick = () => decide("discard");
$("#btn-super").onclick = () => decide("super");
$("#btn-undo").onclick = undo;
$("#btn-open").onclick = () => state.queue[0] && open(safeUrl(state.queue[0].url), "_blank", "noopener");
$("#refresh").onclick = async () => {
  // One source per request keeps each Worker invocation within free-plan CPU limits.
  let saved = 0;
  for (const src of ["hackernews", "github", "reddit"]) {
    toast(`Fetching ${src}…`);
    try { saved += (await api(`/api/ingest?source=${src}`, { method: "POST" })).stats.saved || 0; } catch (e) { if (e.message === "unauthorized") return; }
  }
  toast(`Saved ${saved} items`);
  state.seen.clear(); loadFeed();
};
$("#lib-search").oninput = renderLibrary;
$("#lib-status").onchange = renderLibrary;
addEventListener("keydown", (e) => {
  if ($("#swipe").hidden || e.target.matches("input, textarea, select")) return;
  if (e.key === "ArrowRight") decide("keep");
  else if (e.key === "ArrowLeft") decide("discard");
  else if (e.key === "ArrowUp") { e.preventDefault(); decide("super"); }
  else if (e.key === "Backspace") undo();
  else if (e.key === "Enter") $("#btn-open").click();
});

async function start() {
  show("swipe");
  await flush();
  refreshLibCount();
}

(async () => {
  try { await api("/api/me"); start(); } catch { show("login"); }
})();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
