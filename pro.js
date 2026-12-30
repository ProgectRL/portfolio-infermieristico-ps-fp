// Stile professionale (fase 1 del restyling, dicembre 2026).
// Cambia solo l'aspetto: colori, carattere, icone a linea, barra di navigazione in basso,
// intestazione compatta con menu, tema scuro. Nessun dato e nessuna logica cambiano:
// i pulsanti nuovi "premono" quelli originali, che restano nascosti nella pagina.
//
// Chi lo vede: config.js -> STILE_PRO_VISIBILE_A (aperto a tutti dal 17/12/2026).
// Il coordinatore puo' tornare allo stile classico dal menu per confrontare.
import { ICONE } from "./icone-linea.js";
import { copiaIcona } from "./avatars.js";

const $ = (s) => document.querySelector(s);
const html = document.documentElement;
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const K_ULTIMO = "stile-pro-ultimo";   // "1" se l'ultimo accesso su questo telefono era in stile pro (serve per la pagina di login)
const K_CLASSICO = "stile-pro-classico"; // "1" se il coordinatore ha scelto di tornare allo stile classico
const K_TEMA = "stile-pro-tema";       // auto | chiaro | scuro

export const stileProAttivo = () => html.classList.contains("pro");

// Icona a linea come stringa SVG
export function ic(nome, dim = 20) {
  return `<svg class="ic" width="${dim}" height="${dim}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ` +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONE[nome] || ""}</svg>`;
}
// Nello stile pro l'icona, in quello classico l'emoji di sempre
export const icona = (nome, emoji, dim = 18) => (stileProAttivo() ? ic(nome, dim) : emoji);

// Voci della barra di navigazione. Le "principali" stanno sempre nella barra in basso;
// le altre finiscono sotto "Altro" sul telefono (sul computer si vedono tutte).
const VOCI = [
  { scheda: "home", nome: "Home", icona: "home", principale: true },
  { scheda: "miei", nome: "Portfolio", icona: "portfolio", principale: true },
  { scheda: "quiz", nome: "Quiz", icona: "quiz", principale: true },
  { scheda: "cambi", nome: "Turni", icona: "cambi", principale: true },
  { scheda: "panoramica", nome: "Reparto", icona: "panoramica" },
  { scheda: "casi", nome: "Casi clinici", icona: "casi" },
  { scheda: "allenamento", nome: "Allenamento", icona: "allenamento" },
  { scheda: "convegni", nome: "Corsi e convegni", icona: "calendario" },
  { scheda: "biblioteca", nome: "Biblioteca", icona: "biblioteca" },
  { scheda: "segnalazioni", nome: "Segnalazioni", icona: "segnalazioni" },
  { scheda: "personale", nome: "Personale", icona: "personale" },
];

let osservatore = null;

function applicaTema() {
  const t = localStorage.getItem(K_TEMA) || "auto";
  html.dataset.tema = t;
  const scuro = t === "scuro" || (t === "auto" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = stileProAttivo() ? (scuro ? "#0b1220" : "#0f2a44") : "#1f4e79";
}
window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", applicaTema);

function accendi(si) {
  html.classList.toggle("pro", si);
  applicaTema();
}

// All'apertura, prima del login: se l'ultimo accesso era in stile pro, la pagina di login lo usa gia'
export function preparaStilePro() {
  if (localStorage.getItem(K_ULTIMO) === "1") accendi(true);
  costruisciMarchio();
}

// Dopo il login (o al cambio utente)
export function applicaStilePro(io, cfg) {
  if (!io) { costruisciNav(false); return; } // pagina di login: resta lo stile dell'ultimo accesso
  const ammesso = (cfg.STILE_PRO_VISIBILE_A || ["coordinatore"]).includes(io.ruolo);
  const si = ammesso && !(io.ruolo === "coordinatore" && localStorage.getItem(K_CLASSICO) === "1");
  localStorage.setItem(K_ULTIMO, si ? "1" : "0");
  accendi(si);
  costruisciNav(si, io.ruolo === "ospite");
  costruisciMenu(si, io, ammesso);
}

// --- Marchio in alto a sinistra ----------------------------------------
function costruisciMarchio() {
  if ($(".pro-marchio")) return;
  const m = document.createElement("div");
  m.className = "pro-marchio";
  m.innerHTML = `<span class="pro-logo">${ic("ecg", 20)}</span>
    <span class="pro-nomi"><b>Portfolio PS</b><small>Formazione · Pronto Soccorso</small></span>`;
  $("#barra").prepend(m);
}

// --- Barra di navigazione ------------------------------------------------
function costruisciNav(si, ospite = false) {
  osservatore?.disconnect(); osservatore = null;
  $(".pro-nav")?.remove(); $(".pro-altro")?.remove();
  if (!si) return;
  const nav = document.createElement("nav");
  nav.className = "pro-nav";
  nav.setAttribute("aria-label", "Sezioni");
  const foglio = document.createElement("div");
  foglio.className = "pro-altro"; foglio.hidden = true;
  $("#barra").after(nav); // sul telefono e' fissata in basso, sul computer sta sotto l'intestazione
  document.body.append(foglio);

  const disegna = () => {
    const orig = (s) => document.querySelector(`.schede button[data-scheda="${s}"]`);
    // Barra dell'ospite: le sezioni di esercizio; Biblioteca e Corsi e convegni sotto "Altro"
    const visibili = VOCI.filter((v) => orig(v.scheda) && !orig(v.scheda).hidden).map((v) => (ospite ? { ...v, principale: ["home", "quiz", "casi", "allenamento"].includes(v.scheda) } : v));
    const attiva = document.querySelector(".schede button.attiva")?.dataset.scheda;
    const bollino = (s) => {
      const b = orig(s)?.querySelector(".bollino");
      return b && !b.hidden ? `<span class="pro-bollino">${esc(b.textContent)}</span>` : "";
    };
    const secondarie = visibili.filter((v) => !v.principale);
    const altroAttivo = secondarie.some((v) => v.scheda === attiva);
    const voce = (v, cls = "") => `<button type="button" class="pro-voce ${cls}${v.scheda === attiva ? " attiva" : ""}" data-pro-scheda="${v.scheda}"
      ${v.scheda === attiva ? 'aria-current="page"' : ""}>${ic(v.icona, 22)}<span>${esc(v.nome)}</span>${bollino(v.scheda)}</button>`;
    nav.innerHTML = visibili.map((v) => voce(v, v.principale ? "" : "secondaria")).join("") +
      (secondarie.length ? `<button type="button" class="pro-voce solo-telefono${altroAttivo ? " attiva" : ""}" data-pro-altro>
        ${ic("altro", 22)}<span>Altro</span>${secondarie.some((v) => bollino(v.scheda)) ? '<span class="pro-bollino">•</span>' : ""}</button>` : "");
    foglio.innerHTML = `<div class="pro-altro-pannello" role="menu">
      ${secondarie.map((v) => `<button type="button" role="menuitem" class="pro-altro-voce${v.scheda === attiva ? " attiva" : ""}" data-pro-scheda="${v.scheda}">
        ${ic(v.icona, 20)}<span>${esc(orig(v.scheda).childNodes[0].textContent.trim())}</span>${bollino(v.scheda)}${ic("freccia", 18)}</button>`).join("")}</div>`;
  };
  disegna();

  const vai = (s) => {
    foglio.hidden = true;
    document.querySelector(`.schede button[data-scheda="${s}"]`)?.click();
    window.scrollTo({ top: 0 });
  };
  nav.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.hasAttribute("data-pro-altro")) { foglio.hidden = !foglio.hidden; return; }
    vai(b.dataset.proScheda);
  });
  foglio.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pro-scheda]");
    if (b) vai(b.dataset.proScheda); else if (e.target === foglio) foglio.hidden = true;
  });
  // Le schede originali cambiano (attiva, nascoste, bollini): la barra si ridisegna da sola
  osservatore = new MutationObserver(disegna);
  osservatore.observe($(".schede"), { subtree: true, attributes: true, attributeFilter: ["class", "hidden"], childList: true, characterData: true });
}

// --- Menu personale (icona in alto a destra) ---------------------------
function costruisciMenu(si, io, ammesso) {
  $(".pro-menu-btn")?.remove(); $(".pro-menu")?.remove();
  if (!ammesso) return;
  const RUOLI = { infermiere: "Infermiere", referente: "Referente", coordinatore: "Coordinatore", ospite: "Ospite" };
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "pro-menu-btn"; btn.setAttribute("aria-haspopup", "menu");
  btn.setAttribute("aria-label", "Menu personale");
  const menu = document.createElement("div");
  menu.className = "pro-menu"; menu.hidden = true; menu.setAttribute("role", "menu");
  if (!si) {
    // Stile classico scelto dal coordinatore: un solo pulsante per tornare al nuovo
    btn.className = "secondario pro-prova-btn"; btn.innerHTML = "Nuovo stile";
    btn.addEventListener("click", () => { localStorage.setItem(K_CLASSICO, "0"); location.reload(); });
    $("#barra .utente").append(btn);
    return;
  }
  const tema = () => localStorage.getItem(K_TEMA) || "auto";
  const disegna = () => {
    btn.innerHTML = copiaIcona($("#btn-avatar").innerHTML);
    menu.innerHTML = `
      <div class="pro-menu-chi">${copiaIcona($("#btn-avatar").innerHTML)}<div><b>${esc(io.nome)} ${esc(io.cognome)}</b><small>${RUOLI[io.ruolo] || ""} · codice ${esc(io.codice)}</small></div></div>
      <button type="button" role="menuitem" data-m="icona">${ic("utente")}Cambia icona</button>
      ${$("#btn-password").hidden ? "" : `<button type="button" role="menuitem" data-m="password">${ic("chiave")}Cambia password</button>`}
      <div class="pro-menu-tema" role="group" aria-label="Aspetto">
        ${[["auto", "Auto", "auto"], ["chiaro", "Chiaro", "sole"], ["scuro", "Scuro", "luna"]].map(([k, n, i]) =>
          `<button type="button" data-tema="${k}" class="${tema() === k ? "attiva" : ""}" aria-pressed="${tema() === k}">${ic(i, 16)}${n}</button>`).join("")}
      </div>
      <button type="button" role="menuitem" data-m="info">${ic("info")}Informazioni</button>
      ${io.ruolo === "coordinatore" ? `<button type="button" role="menuitem" data-m="stile">${ic("stile")}Torna allo stile classico</button>` : ""}
      <button type="button" role="menuitem" data-m="esci" class="pro-menu-esci">${ic("esci")}Esci</button>`;
  };
  disegna();
  $("#barra .utente").append(btn);
  document.body.append(menu);
  btn.addEventListener("click", (e) => { e.stopPropagation(); disegna(); menu.hidden = !menu.hidden; });
  document.addEventListener("click", (e) => { if (!menu.hidden && !menu.contains(e.target) && e.target !== btn) menu.hidden = true; });
  menu.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.tema) { localStorage.setItem(K_TEMA, b.dataset.tema); applicaTema(); disegna(); return; }
    menu.hidden = true;
    if (b.dataset.m === "icona") $("#btn-avatar").click();
    if (b.dataset.m === "password") $("#btn-password").click();
    if (b.dataset.m === "esci") $("#btn-esci").click();
    if (b.dataset.m === "info") { $("#scheda-info")?.click(); window.scrollTo({ top: 0 }); }
    if (b.dataset.m === "stile") {
      localStorage.setItem(K_CLASSICO, "1");
      location.reload();
    }
  });
}
