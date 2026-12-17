"use strict";

/* ===== Buscathor ===== */

const STORE_SAVED = "buscathor.saved";
const STORE_CFG = "buscathor.cfg";
const PAGE_SIZE = 10;

// Sitios donde NUNCA se ofrece descarga (solo guardar enlace y ver)
const NO_DOWNLOAD_HOSTS = [
  "youtube.com", "youtu.be", "youtube-nocookie.com",
  "facebook.com", "fb.watch", "instagram.com", "tiktok.com",
  "twitter.com", "x.com", "netflix.com", "primevideo.com", "disneyplus.com", "twitch.tv"
];
// Fuentes libres: se marcan como "descargable" si ofrecen archivo directo
const FREE_HOSTS = [
  "archive.org", "pexels.com", "pixabay.com", "commons.wikimedia.org",
  "upload.wikimedia.org", "blender.org", "mixkit.co", "videvo.net"
];
const DIRECT_FILE = /\.(mp4|webm|ogv|m4v|mov)(\?|#|$)/i;

const $ = (s) => document.querySelector(s);

/* ---------- almacenamiento ---------- */
function load(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; }
  catch { return fallback; }
}
function save(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* sin espacio o bloqueado */ }
}
let saved = load(STORE_SAVED, []);
let cfg = load(STORE_CFG, { key: "", cx: "" });
let state = { q: "", start: 1, items: [], total: 0 };

/* ---------- utilidades ---------- */
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}
function hostMatches(host, list) {
  return list.some((h) => host === h || host.endsWith("." + h));
}
function safeUrl(u) {
  try { const p = new URL(u); return /^https?:$/.test(p.protocol) ? p.href : ""; } catch { return ""; }
}
function youtubeId(url) {
  try {
    const u = new URL(url);
    if (u.hostname.endsWith("youtu.be")) return u.pathname.slice(1).split("/")[0];
    if (u.hostname.endsWith("youtube.com")) {
      if (u.pathname === "/watch") return u.searchParams.get("v");
      const m = u.pathname.match(/^\/(embed|shorts)\/([\w-]{6,})/);
      if (m) return m[2];
    }
  } catch { /* ignorar */ }
  return null;
}

/* Normaliza un resultado de la API de Google a nuestro formato */
function fromGoogle(it) {
  const pm = it.pagemap || {};
  const vo = (pm.videoobject || [])[0] || {};
  const link = safeUrl(it.link);
  const yt = youtubeId(link);
  let thumb = (pm.cse_thumbnail || [])[0]?.src || (pm.cse_image || [])[0]?.src || vo.thumbnailurl || "";
  if (yt) thumb = `https://i.ytimg.com/vi/${encodeURIComponent(yt)}/hqdefault.jpg`;
  const fileUrl = [vo.contenturl, link].map(safeUrl).find((u) => u && DIRECT_FILE.test(u)) || "";
  return {
    id: link, url: link, title: it.title || link,
    snippet: it.snippet || "", thumb: safeUrl(thumb), file: fileUrl,
  };
}

/* ---------- modo demo ---------- */
const DEMO = [
  {
    title: "Big Buck Bunny (Blender Foundation) – archivo directo, licencia CC-BY",
    url: "https://peach.blender.org/", file: "https://download.blender.org/peach/bigbuckbunny_movies/BigBuckBunny_320x180.mp4",
    snippet: "Cortometraje abierto de Blender. Archivo MP4 directo: aquí aparece el botón de descarga.", thumb: "",
  },
  {
    title: "Sintel – tráiler (Blender Foundation) – archivo directo, licencia CC-BY",
    url: "https://durian.blender.org/", file: "https://download.blender.org/durian/trailer/sintel_trailer-480p.mp4",
    snippet: "Tráiler de la película abierta Sintel. También descargable por ser archivo libre.", thumb: "",
  },
  {
    title: "Big Buck Bunny en YouTube – solo guardar y ver, sin descarga",
    url: "https://www.youtube.com/watch?v=YE7VzlLtp-4", file: "",
    snippet: "Resultado de YouTube: se puede guardar el enlace y reproducir, pero Buscathor no ofrece descarga.", thumb: "",
  },
].map((d) => ({ ...d, id: d.url, thumb: youtubeId(d.url) ? `https://i.ytimg.com/vi/${youtubeId(d.url)}/hqdefault.jpg` : "" }));

/* ---------- búsqueda ---------- */
async function search(q, start = 1) {
  state = { q, start, items: [], total: 0 };
  const status = $("#status");
  const results = $("#results");
  results.innerHTML = "";
  $("#pager").hidden = true;
  setCompact();

  if (!cfg.key || !cfg.cx) {
    status.textContent = `Modo demo: resultados de ejemplo para “${q}”. Configura tu API key para buscar de verdad.`;
    state.items = DEMO;
    renderResults();
    return;
  }

  status.textContent = "Buscando…";
  try {
    const url = new URL("https://www.googleapis.com/customsearch/v1");
    url.search = new URLSearchParams({
      key: cfg.key, cx: cfg.cx, q: q + " video", num: String(PAGE_SIZE), start: String(start), safe: "active",
    });
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || `Error ${res.status}`);
    state.items = (data.items || []).map(fromGoogle).filter((x) => x.url);
    state.total = Number(data.searchInformation?.totalResults || 0);
    status.textContent = state.items.length
      ? `Cerca de ${state.total.toLocaleString("es")} resultados`
      : "Sin resultados.";
    renderResults();
    $("#pager").hidden = false;
    $("#prev").disabled = start <= 1;
    $("#next").disabled = !data.queries?.nextPage;
    $("#page-label").textContent = `Página ${Math.floor((start - 1) / PAGE_SIZE) + 1}`;
  } catch (e) {
    status.textContent = "No se pudo buscar: " + e.message;
  }
}

/* ---------- renderizado ---------- */
function isSaved(id) { return saved.some((s) => s.id === id); }

function canDownload(item) {
  if (!item.file) return false;
  const host = hostOf(item.file);
  const pageHost = hostOf(item.url);
  if (hostMatches(host, NO_DOWNLOAD_HOSTS) || hostMatches(pageHost, NO_DOWNLOAD_HOSTS)) return false;
  return true;
}

function cardHTML(item, idx, scope) {
  const host = hostOf(item.url);
  const free = canDownload(item) && (hostMatches(host, FREE_HOSTS) || hostMatches(hostOf(item.file), FREE_HOSTS));
  const thumbStyle = item.thumb ? `style="background-image:url('${esc(item.thumb)}')"` : "";
  const on = isSaved(item.id);
  return `
  <article class="card" data-scope="${scope}" data-i="${idx}">
    <button class="thumb ${item.thumb ? "" : "nothumb"}" ${thumbStyle} data-act="play" aria-label="Reproducir">
      <span class="play">▶</span>
    </button>
    <div class="info">
      <a class="title" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${esc(item.title)}</a>
      <div class="src">${esc(host)}</div>
      ${free ? '<span class="badge">descargable · fuente libre</span>' : ""}
      <div class="snip">${esc(item.snippet)}</div>
      <div class="actions">
        <button data-act="save" class="${on ? "on" : ""}">${on ? "★ Guardado" : "☆ Guardar"}</button>
        ${canDownload(item) ? `<a class="dl" data-act="dl" href="${esc(item.file)}" download target="_blank" rel="noopener noreferrer">⬇ Descargar</a>` : ""}
      </div>
    </div>
  </article>`;
}

function renderResults() {
  $("#results").innerHTML = state.items.map((it, i) => cardHTML(it, i, "r")).join("");
}

function renderSaved() {
  const f = $("#saved-filter").value.trim().toLowerCase();
  const list = saved.filter((s) => !f || (s.title + " " + s.url).toLowerCase().includes(f));
  $("#saved-empty").hidden = saved.length > 0;
  $("#saved-list").innerHTML = list.map((it) => cardHTML(it, saved.indexOf(it), "s")).join("");
  $("#saved-count").textContent = String(saved.length);
}

function setCompact() { $("#top").classList.remove("home"); }

/* ---------- reproducir ---------- */
function play(item) {
  const body = $("#player-body");
  const yt = youtubeId(item.url);
  if (yt) {
    body.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(yt)}" allow="accelerometer; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
  } else if (item.file) {
    body.innerHTML = `<video src="${esc(item.file)}" controls autoplay></video>`;
  } else {
    window.open(item.url, "_blank", "noopener,noreferrer");
    return;
  }
  $("#player-dialog").showModal();
}
$("#player-close").onclick = () => $("#player-dialog").close();
$("#player-dialog").addEventListener("close", () => { $("#player-body").innerHTML = ""; });

/* ---------- eventos ---------- */
function onCardClick(e) {
  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  const card = btn.closest(".card");
  const idx = Number(card.dataset.i);
  const item = card.dataset.scope === "s" ? saved[idx] : state.items[idx];
  if (!item) return;
  if (btn.dataset.act === "play") play(item);
  if (btn.dataset.act === "save") toggleSave(item);
}
$("#results").addEventListener("click", onCardClick);
$("#saved-list").addEventListener("click", onCardClick);

function toggleSave(item) {
  if (isSaved(item.id)) saved = saved.filter((s) => s.id !== item.id);
  else saved.unshift({ id: item.id, url: item.url, title: item.title, snippet: item.snippet, thumb: item.thumb, file: item.file, at: Date.now() });
  save(STORE_SAVED, saved);
  renderResults();
  renderSaved();
}

$("#search-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = $("#q").value.trim();
  if (!q) return;
  showTab("search");
  search(q, 1);
});
$("#next").onclick = () => search(state.q, state.start + PAGE_SIZE);
$("#prev").onclick = () => search(state.q, Math.max(1, state.start - PAGE_SIZE));

function showTab(name) {
  const isSearch = name === "search";
  $("#view-search").hidden = !isSearch;
  $("#view-saved").hidden = isSearch;
  $("#tab-search").classList.toggle("active", isSearch);
  $("#tab-saved").classList.toggle("active", !isSearch);
  if (!isSearch) { setCompact(); renderSaved(); }
}
$("#tab-search").onclick = () => showTab("search");
$("#tab-saved").onclick = () => showTab("saved");
$("#saved-filter").addEventListener("input", renderSaved);

$("#btn-clear").onclick = () => {
  if (saved.length && confirm("¿Vaciar todos los guardados?")) {
    saved = []; save(STORE_SAVED, saved); renderSaved(); renderResults();
  }
};
$("#btn-export").onclick = () => {
  const blob = new Blob([JSON.stringify(saved, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "buscathor-guardados.json";
  a.click();
  URL.revokeObjectURL(a.href);
};

/* ---------- configuración ---------- */
function updateModeNote() {
  $("#mode-note").textContent = cfg.key && cfg.cx
    ? "Búsqueda web activa (Google)."
    : "Modo demo: añade tu API key en ⚙ Configuración para buscar en toda la web.";
}
$("#btn-settings").onclick = () => {
  $("#cfg-key").value = cfg.key;
  $("#cfg-cx").value = cfg.cx;
  $("#settings-dialog").showModal();
};
$("#settings-form").addEventListener("submit", (e) => {
  if (e.submitter?.value === "save") {
    cfg = { key: $("#cfg-key").value.trim(), cx: $("#cfg-cx").value.trim() };
    save(STORE_CFG, cfg);
    updateModeNote();
  }
});

/* ---------- inicio ---------- */
updateModeNote();
renderSaved();
