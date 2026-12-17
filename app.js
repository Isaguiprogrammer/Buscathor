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
let cfg = load(STORE_CFG, { key: "" });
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

/* Normaliza un resultado de video de Serper (resultados de Google) a nuestro formato */
function fromSerper(it) {
  const link = safeUrl(it.link);
  const yt = youtubeId(link);
  let thumb = it.imageUrl || "";
  if (yt) thumb = `https://i.ytimg.com/vi/${encodeURIComponent(yt)}/hqdefault.jpg`;
  const dm = link.match(/dailymotion\.com\/video\/([a-z0-9]+)/i);
  if (!thumb && dm) thumb = `https://www.dailymotion.com/thumbnail/video/${dm[1]}`;
  const meta = [it.channel, it.source, it.duration, it.date].filter(Boolean).join(" · ");
  const fileUrl = DIRECT_FILE.test(link) ? link : "";
  return {
    id: link, url: link, title: it.title || link,
    snippet: [it.snippet, meta].filter(Boolean).join(" — "), thumb: safeUrl(thumb), file: fileUrl,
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

  if (!cfg.key) {
    status.textContent = `Modo demo: resultados de ejemplo para “${q}”. Configura tu API key de Serper para buscar de verdad.`;
    state.items = DEMO;
    renderResults();
    return;
  }

  status.textContent = "Buscando…";
  const pageNum = Math.floor((start - 1) / PAGE_SIZE) + 1;
  try {
    const res = await fetch("https://google.serper.dev/videos", {
      method: "POST",
      headers: { "X-API-KEY": cfg.key, "Content-Type": "application/json" },
      body: JSON.stringify({ q, num: PAGE_SIZE, page: pageNum, hl: "es" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message || `Error ${res.status}`);
    state.items = (data.videos || []).map(fromSerper).filter((x) => x.url);
    status.textContent = state.items.length ? `Resultados de video para “${q}”` : "Sin resultados.";
    renderResults();
    $("#pager").hidden = false;
    $("#prev").disabled = pageNum <= 1;
    $("#next").disabled = state.items.length < PAGE_SIZE;
    $("#page-label").textContent = `Página ${pageNum}`;
  } catch (e) {
    const blocked = e instanceof TypeError; // fallo de red o CORS
    status.textContent = "No se pudo buscar: " + (blocked
      ? "el navegador no pudo conectar con Serper (puede ser un bloqueo CORS, una extensión o falta de internet)."
      : e.message);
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

/* ---------- miniaturas (con alternativas en cadena) ----------
   1) imagen que trae el resultado (sin enviar "referrer", para evitar bloqueos de hotlink)
   2) si es un archivo de video directo: primer fotograma del propio video
   3) cuadro con el logo y el nombre del sitio (nunca queda vacío) */
function placeholderHTML(item) {
  const host = hostOf(item.url) || "video";
  const fav = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
  return `<span class="ph"><img class="fav" src="${esc(fav)}" alt="" width="40" height="40" referrerpolicy="no-referrer"><b>${esc(host)}</b></span>`;
}
function frameHTML(item) {
  return `<video class="th" muted playsinline preload="metadata" src="${esc(item.file)}#t=0.5"></video>`;
}
function thumbHTML(item) {
  if (item.thumb) return `<img class="th" src="${esc(item.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">`;
  if (item.file) return frameHTML(item);
  return placeholderHTML(item);
}
function itemOfCard(card) {
  const idx = Number(card.dataset.i);
  return card.dataset.scope === "s" ? saved[idx] : state.items[idx];
}
// Los eventos "error" no suben por el DOM: se escuchan en la fase de captura
document.addEventListener("error", (e) => {
  const el = e.target;
  if (!(el instanceof HTMLElement)) return;
  if (el.classList.contains("fav")) { el.style.display = "none"; return; }
  if (!el.classList.contains("th")) return;
  const card = el.closest(".card");
  const item = card && itemOfCard(card);
  if (!item) return;
  // imagen rota -> intenta fotograma del video; si ya era video (o no hay archivo) -> cuadro de sitio
  el.outerHTML = el.tagName === "IMG" && item.file ? frameHTML(item) : placeholderHTML(item);
}, true);

function cardHTML(item, idx, scope) {
  const host = hostOf(item.url);
  const free = canDownload(item) && (hostMatches(host, FREE_HOSTS) || hostMatches(hostOf(item.file), FREE_HOSTS));
  const on = isSaved(item.id);
  return `
  <article class="card" data-scope="${scope}" data-i="${idx}">
    <button class="thumb" data-act="play" aria-label="Reproducir">
      ${thumbHTML(item)}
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
  const item = itemOfCard(card);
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
  $("#mode-note").textContent = cfg.key
    ? "Búsqueda activa (resultados de Google vía Serper)."
    : "Modo demo: añade tu API key de Serper en ⚙ Configuración para buscar de verdad.";
}
$("#btn-settings").onclick = () => {
  $("#cfg-key").value = cfg.key;
  $("#settings-dialog").showModal();
};
$("#settings-form").addEventListener("submit", (e) => {
  if (e.submitter?.value === "save") {
    cfg = { key: $("#cfg-key").value.trim() };
    save(STORE_CFG, cfg);
    updateModeNote();
  }
});

/* ---------- inicio ---------- */
updateModeNote();
renderSaved();
