// Casi clinici a tappe: scenario, una decisione per tappa, debriefing con le linee guida.
// Le soluzioni stanno nel database e arrivano solo dopo aver risposto (funzioni casi_*).
// Chi vede la sezione lo decide il database (all'inizio: coordinatore e referenti).
// In modalita' demo i casi si leggono da casi/casi.json e le risposte restano nel browser.
import { icona } from "./pro.js";

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mostra = (el, si) => { el.hidden = !si; };
const LETTERE = ["A", "B", "C", "D", "E", "F"];
const linkSicuro = (u) => (/^https?:\/\//i.test(u || "") ? u : "");
const fmtData = (iso) => (iso ? new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");

let motore = null, stato = null, caso = null, esiti = [], visibili = 1;

// ---------------------------------------------------------------------
// Motore: Supabase (funzioni rpc) oppure demo nel browser
// ---------------------------------------------------------------------
function motoreSupabase(rpc) {
  return {
    stato: () => rpc("casi_stato"),
    elenco: () => rpc("casi_elenco"),
    apri: (id) => rpc("casi_apri", { p_id: id }),
    rispondi: (id, tappa, scelta) => rpc("casi_rispondi", { p_id: id, p_tappa: tappa, p_scelta: scelta }),
    pubblica: (id, si) => rpc("casi_pubblica", { p_id: id, p_si: si }),
    apriATutti: (si) => rpc("casi_apri_a_tutti", { p_si: si }),
  };
}

// Demo: stesse regole del database, dati nel browser (prova con C001 / R001 / I001)
function motoreDemo(io) {
  const CH = "portfolio-demo-casi-v1";
  let casi = null;
  const leggi = () => JSON.parse(localStorage.getItem(CH) || '{"aperto_a":["coordinatore","referente"],"stati":{},"risposte":[]}');
  const salva = (s) => localStorage.setItem(CH, JSON.stringify(s));
  const coord = io.ruolo === "coordinatore";
  const resp = ["coordinatore", "referente"].includes(io.ruolo);
  const ospite = io.ruolo === "ospite";
  const visibile = (s) => coord || s.aperto_a.includes(ospite ? "infermiere" : io.ruolo);
  async function carica() {
    if (!casi) casi = (await (await fetch("casi/casi.json", { cache: "no-cache" })).json()).map((c, i) => ({ ...c, id: i + 1 }));
    const s = leggi();
    casi.forEach((c) => { if (!s.stati[c.id]) s.stati[c.id] = { stato: "pubblicato", il: new Date().toISOString() }; });
    salva(s);
    return s;
  }
  const leggiCaso = (s, id) => {
    if (!visibile(s)) throw new Error("Sezione non disponibile");
    const c = casi.find((x) => x.id === id);
    if (!c || !(s.stati[c.id].stato === "pubblicato" || resp)) throw new Error("Caso non trovato");
    return c;
  };
  const esito = (s, c, tappa, scelta) => {
    const t = c.tappe[tappa];
    const gruppo = t.opzioni.map((_, i) => s.risposte.filter((r) => r.caso === c.id && r.tappa === tappa && r.scelta === i).length);
    return { tappa, scelta, corretta: t.opzioni.findIndex((o) => o.corretta), commenti: t.opzioni.map((o) => o.commento),
      spiegazione: t.spiegazione, ...(ospite ? {} : { gruppo, risposte_gruppo: gruppo.reduce((a, b) => a + b, 0) }) };
  };
  const mie = (s, c) => s.risposte.filter((r) => r.caso === c.id && r.utente === io.id).sort((a, b) => a.tappa - b.tappa);
  return {
    async stato() {
      const s = await carica();
      return { visibile: visibile(s), coordinatore: coord, responsabile: resp, aperto_a: s.aperto_a,
        da_fare: visibile(s) ? casi.filter((c) => s.stati[c.id].stato === "pubblicato" && !mie(s, c).length).length : 0 };
    },
    async elenco() {
      const s = await carica();
      if (!visibile(s)) throw new Error("Sezione non disponibile");
      return casi.filter((c) => s.stati[c.id].stato === "pubblicato" || resp).map((c) => ({
        id: c.id, codice: c.codice, titolo: c.titolo, stato: s.stati[c.id].stato, pubblicato_il: s.stati[c.id].stato === "pubblicato" ? s.stati[c.id].il : null,
        sottotitolo: c.sottotitolo, area: c.area, durata: c.durata, autore: c.autore, n_tappe: c.tappe.length,
        mie: mie(s, c).length, partecipanti: new Set(s.risposte.filter((r) => r.caso === c.id).map((r) => r.utente)).size }));
    },
    async apri(id) {
      const s = await carica(); const c = leggiCaso(s, id);
      const m = mie(s, c);
      return { id: c.id, codice: c.codice, stato: s.stati[c.id].stato, titolo: c.titolo, sottotitolo: c.sottotitolo, area: c.area,
        autore: c.autore, durata: c.durata, avvertenza: c.avvertenza, presentazione: c.presentazione,
        tappe: c.tappe.map((t) => ({ titolo: t.titolo, situazione: t.situazione, parametri: t.parametri, domanda: t.domanda, opzioni: t.opzioni.map((o) => o.testo) })),
        esiti: m.map((r) => esito(s, c, r.tappa, r.scelta)),
        debriefing: m.length >= c.tappe.length ? c.debriefing : null };
    },
    async rispondi(id, tappa, scelta) {
      const s = await carica(); const c = leggiCaso(s, id);
      if (!(tappa >= 0 && tappa < c.tappe.length)) throw new Error("Tappa non valida");
      if (!s.risposte.some((r) => r.caso === c.id && r.utente === io.id && r.tappa === tappa)) {
        s.risposte.push({ caso: c.id, utente: io.id, tappa, scelta }); salva(s);
      }
      return { ...esito(s, c, tappa, scelta), debriefing: tappa === c.tappe.length - 1 ? c.debriefing : null };
    },
    async pubblica(id, si) {
      if (!coord) throw new Error("Solo il coordinatore");
      const s = await carica(); s.stati[id] = { stato: si ? "pubblicato" : "bozza", il: new Date().toISOString() }; salva(s);
    },
    async apriATutti(si) {
      if (!coord) throw new Error("Solo il coordinatore");
      const s = await carica(); s.aperto_a = si ? ["infermiere", "referente", "coordinatore"] : ["coordinatore", "referente"]; salva(s);
    },
  };
}

// ---------------------------------------------------------------------
// Interfaccia
// ---------------------------------------------------------------------
// Chiamata al login: dice se mostrare la scheda e quanti casi sono ancora da fare
export async function statoCasi({ demo, rpc, profilo }) {
  motore = demo ? motoreDemo(profilo) : motoreSupabase(rpc);
  caso = null;
  try {
    stato = await motore.stato();
    aggiornaBollino();
    return { visibile: !!stato.visibile, daFare: stato.da_fare || 0 };
  } catch { stato = null; return { visibile: false, daFare: 0 }; }
}

// Per la Home: quanti casi pubblicati restano da risolvere (si aggiorna mentre si gioca)
export const casiDaFare = () => stato?.da_fare || 0;

function aggiornaBollino() {
  const b = $("#cc-bollino");
  const n = stato?.da_fare || 0;
  b.textContent = n; mostra(b, n > 0);
}

const errore = (e) => { $("#cc-errore").textContent = e.message; };

export function apriCasi() {
  $("#cc-errore").textContent = "";
  if (caso) { mostraCaso(); return; }
  mostraElenco().catch(errore);
}

async function mostraElenco() {
  caso = null;
  mostra($("#cc-caso"), false);
  const box = $("#cc-elenco");
  mostra(box, true);
  box.innerHTML = `<p class="nota">Caricamento...</p>`;
  stato = await motore.stato();
  aggiornaBollino();
  const lista = await motore.elenco();
  const tutti = (stato.aperto_a || []).includes("infermiere");
  box.innerHTML = `
    ${stato.coordinatore ? `<div class="card cc-apertura"><p class="nota"><span>${tutti
      ? "I casi clinici sono <b>aperti a tutti</b>: li vedono anche gli infermieri (solo quelli pubblicati)."
      : "Periodo di prova: la sezione la vedete <b>solo tu e i referenti</b>."}</span>
      <button class="${tutti ? "pericolo" : "secondario"} piccolo" id="cc-btn-apertura" data-si="${tutti ? "0" : "1"}">
      ${tutti ? "Riporta a coordinatore e referenti" : "Apri a tutti gli infermieri"}</button></p></div>` : ""}
    <div class="card">
      <h2>Casi clinici</h2>
      <p class="nota">Scenari a tappe, come nei corsi ALS e ATLS: leggi la situazione, scegli cosa faresti, poi scopri cosa raccomandano le linee guida.
        <span class="no-ospite">Le scelte del gruppo si vedono solo come numeri: nessuno sa cosa hai risposto tu.</span></p>
      ${lista.length ? lista.map(voceCaso).join("") : `<p class="vuoto">Nessun caso disponibile per ora.</p>`}
    </div>`;
}

function voceCaso(c) {
  const fatto = c.mie >= c.n_tappe, iniziato = c.mie > 0;
  const avanzamento = fatto ? `<span class="badge stato-valido">${icona("esatta", "✅", 14)} Completato</span>`
    : iniziato ? `<span class="badge stato-in-scadenza">Tappa ${c.mie + 1} di ${c.n_tappe}</span>`
    : `<span class="badge stato-nessuna">Da iniziare</span>`;
  return `<div class="cc-voce ${c.stato === "bozza" ? "bozza" : ""}">
    <div class="cc-voce-testa">
      <div><b class="cc-voce-titolo">${esc(c.titolo)}</b>
        <div class="nota">${esc(c.sottotitolo || "")}</div></div>
      ${avanzamento}
    </div>
    <div class="cc-meta">
      ${c.area ? `<span class="badge stato-nessuna">${esc(c.area)}</span>` : ""}
      <span class="nota">${c.n_tappe} tappe${c.durata ? ` · circa ${esc(c.durata)}` : ""}</span>
      ${c.stato === "bozza" ? `<span class="badge stato-scaduto">Bozza: non visibile agli infermieri</span>` : c.pubblicato_il ? `<span class="nota">Pubblicato il ${fmtData(c.pubblicato_il)}</span>` : ""}
      ${stato.responsabile ? `<span class="nota">${c.partecipanti} ${c.partecipanti === 1 ? "persona l'ha provato" : "persone l'hanno provato"}</span>` : ""}
    </div>
    <div class="azioni">
      <button data-cc-apri="${c.id}">${fatto ? "Rivedi" : iniziato ? "Continua" : "Inizia"}</button>
      ${stato.coordinatore ? `<button class="secondario piccolo" data-cc-pubblica="${c.id}" data-si="${c.stato === "bozza" ? "1" : "0"}">
        ${c.stato === "bozza" ? "Pubblica" : "Rimetti in bozza"}</button>` : ""}
    </div>
  </div>`;
}

async function apriCaso(id) {
  $("#cc-errore").textContent = "";
  caso = await motore.apri(id);
  esiti = caso.esiti || [];
  visibili = Math.min(esiti.length + 1, caso.tappe.length);
  mostraCaso();
  window.scrollTo({ top: 0 });
}

// Parametri come su un monitor; evidenzia quelli cambiati rispetto alla tappa prima
function monitor(par, prima) {
  if (!par) return "";
  return `<div class="cc-monitor">${Object.entries(par).map(([k, v]) => {
    const cambiato = prima && prima[k] !== undefined && prima[k] !== v;
    const allarme = /^(FV|TV|PEA|Asistolia)$/i.test(String(v)) || (k !== "GCS" && v === "—");
    return `<div class="cc-param${cambiato ? " cambiato" : ""}${allarme ? " allarme" : ""}"><small>${esc(k)}</small><b>${esc(v)}</b></div>`;
  }).join("")}</div>`;
}

function opzioniHtml(t, e, i) {
  const tot = e ? e.risposte_gruppo || 0 : 0;
  return `<div class="qz-opzioni">${t.opzioni.map((o, j) => {
    let cl = "";
    if (e) cl = j === e.corretta ? "giusta" : j === e.scelta ? "sbagliata" : "spenta";
    const perc = e && tot ? Math.round((100 * (e.gruppo?.[j] || 0)) / tot) : null;
    return `<div class="cc-opzione">
      <button class="qz-opzione ${cl}" data-cc-tappa="${i}" data-cc-scelta="${j}" ${e ? "disabled" : ""}>
        <span class="qz-lettera">${LETTERE[j]}</span><span>${esc(o)}</span>
        ${perc !== null ? `<span class="cc-perc">${perc}%</span>` : ""}</button>
      ${e ? `${perc !== null ? `<div class="cc-barra"><span style="width:${perc}%"></span></div>` : ""}
        ${e.commenti?.[j] ? `<p class="cc-commento">${esc(e.commenti[j])}</p>` : ""}` : ""}
    </div>`;
  }).join("")}</div>`;
}

function mostraCaso() {
  mostra($("#cc-elenco"), false);
  const box = $("#cc-caso");
  mostra(box, true);
  const c = caso, n = c.tappe.length;
  const prec = (i) => (i === 0 ? c.presentazione?.parametri : c.tappe[i - 1].parametri);
  let html = `<button class="link" id="cc-indietro">‹ Tutti i casi</button>
    <div class="card cc-testa">
      <div class="intestazione"><h2>${esc(c.titolo)}</h2>${c.area ? `<span class="badge stato-nessuna">${esc(c.area)}</span>` : ""}</div>
      ${c.sottotitolo ? `<p class="nota">${esc(c.sottotitolo)}</p>` : ""}
      ${c.stato === "bozza" ? `<p class="nota">${icona("attenzione", "⚠️", 15)} Caso in bozza: lo vedete solo tu e i referenti.</p>` : ""}
      <p class="nota">${c.autore ? `A cura di: ${esc(c.autore)}` : ""}${c.durata ? ` · circa ${esc(c.durata)}` : ""} · ${n} tappe</p>
      <div class="cc-passi">${c.tappe.map((t, i) => `<span class="${i < esiti.length ? (esiti[i].scelta === esiti[i].corretta ? "giusta" : "sbagliata") : i < visibili ? "attuale" : ""}" title="${esc(t.titolo)}"></span>`).join("")}</div>
    </div>
    <div class="card">
      <h3 class="cc-etichetta">Scenario</h3>
      <p class="cc-situazione">${esc(c.presentazione?.testo)}</p>
      ${monitor(c.presentazione?.parametri)}
    </div>`;
  for (let i = 0; i < visibili; i++) {
    const t = c.tappe[i], e = esiti[i];
    html += `<div class="card cc-tappa" id="cc-tappa-${i}">
      <h3 class="cc-etichetta">Tappa ${i + 1} di ${n} · ${esc(t.titolo)}</h3>
      <p class="cc-situazione">${esc(t.situazione)}</p>
      ${monitor(t.parametri, prec(i))}
      <p class="qz-testo">${esc(t.domanda)}</p>
      ${opzioniHtml(t, e, i)}
      ${e ? `<div class="qz-esito ${e.scelta === e.corretta ? "giusta" : "sbagliata"}">
          ${e.scelta === e.corretta ? `${icona("esatta", "✅")} Scelta giusta.` : `${icona("errata", "❌")} Non è la scelta migliore: la risposta giusta è la <b>${LETTERE[e.corretta]}</b>.`}</div>
        <div class="qz-spiegazione"><h3>Cosa dicono le linee guida</h3><p>${esc(e.spiegazione)}</p></div>
        ${e.risposte_gruppo ? `<p class="nota">Scelte del gruppo: ${e.risposte_gruppo} ${e.risposte_gruppo === 1 ? "risposta" : "risposte"} (conta la prima risposta di ognuno). Dati anonimi.</p>` : ""}
        ${i === visibili - 1 && i < n - 1 ? `<div class="azioni"><button id="cc-avanti">Avanti: tappa ${i + 2} ${icona("freccia", "›", 16)}</button></div>` : ""}`
      : `<p class="nota">Scegli con calma: dopo la risposta vedrai il commento a ogni opzione<span class="no-ospite"> e cosa hanno scelto i colleghi</span>.</p>`}
    </div>`;
  }
  const d = c.debriefing;
  if (d && esiti.length >= n) {
    const giuste = esiti.filter((e) => e.scelta === e.corretta).length;
    html += `<div class="card cc-debriefing" id="cc-debriefing">
      <h2>Debriefing</h2>
      <p class="nota">Hai fatto la scelta giusta in <b>${giuste} tappe su ${n}</b>.</p>
      ${d.testo ? `<p class="cc-situazione">${esc(d.testo)}</p>` : ""}
      ${d.punti?.length ? `<h3>Punti chiave</h3><ul class="cc-punti">${d.punti.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
      ${d.domande_briefing?.length ? `<h3>Da discutere in briefing</h3><ul class="cc-punti domande">${d.domande_briefing.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
      ${d.fonti?.length ? `<h3>Fonti</h3><ul class="cc-fonti">${d.fonti.map((f) => {
        const l = linkSicuro(f.link);
        return `<li>${l ? `<a href="${esc(l)}" target="_blank" rel="noopener">${esc(f.titolo)}</a>` : esc(f.titolo)}</li>`;
      }).join("")}</ul>` : ""}
      ${c.avvertenza ? `<p class="nota cc-avvertenza">${esc(c.avvertenza)}</p>` : ""}
      <div class="azioni"><button class="secondario" id="cc-rifai">Rifai il caso</button><button class="secondario" id="cc-torna">Torna ai casi</button></div>
      <p class="nota">Rifacendolo vedi di nuovo tutte le spiegazioni<span class="no-ospite">; nelle scelte del gruppo resta la tua prima risposta</span>.</p>
    </div>`;
  }
  box.innerHTML = html;
}

async function rispondi(tappa, scelta, bottone) {
  const card = bottone.closest(".cc-tappa");
  card.querySelectorAll(".qz-opzione").forEach((x) => { x.disabled = true; });
  try {
    const e = await motore.rispondi(caso.id, tappa, scelta);
    esiti[tappa] = e;
    if (e.debriefing) caso.debriefing = e.debriefing;
    if (tappa === 0 && stato?.da_fare) { stato.da_fare--; aggiornaBollino(); }
    mostraCaso();
    const dest = tappa === caso.tappe.length - 1 ? $("#cc-debriefing") : $(`#cc-tappa-${tappa}`);
    dest?.querySelector(".qz-esito, h2")?.scrollIntoView({ behavior: "smooth", block: "center" });
  } catch (x) {
    errore(x);
    card.querySelectorAll(".qz-opzione").forEach((b) => { b.disabled = false; });
  }
}

document.addEventListener("click", async (e) => {
  if (!e.target.closest("#scheda-casi-contenuto")) return;
  const t = e.target;
  const apri = t.closest("[data-cc-apri]");
  if (apri) { apriCaso(Number(apri.dataset.ccApri)).catch(errore); return; }
  const pub = t.closest("[data-cc-pubblica]");
  if (pub) {
    try { await motore.pubblica(Number(pub.dataset.ccPubblica), pub.dataset.si === "1"); await mostraElenco(); } catch (x) { errore(x); }
    return;
  }
  const ap = t.closest("#cc-btn-apertura");
  if (ap) {
    if (ap.dataset.conferma !== "1") { ap.dataset.conferma = "1"; ap.textContent = "Tocca di nuovo per confermare"; return; }
    try { await motore.apriATutti(ap.dataset.si === "1"); await mostraElenco(); } catch (x) { errore(x); }
    return;
  }
  const opz = t.closest("button[data-cc-tappa]");
  if (opz && !opz.disabled) { rispondi(Number(opz.dataset.ccTappa), Number(opz.dataset.ccScelta), opz); return; }
  if (t.closest("#cc-avanti")) {
    visibili = Math.min(visibili + 1, caso.tappe.length);
    mostraCaso();
    $(`#cc-tappa-${visibili - 1}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  if (t.closest("#cc-rifai")) { esiti = []; visibili = 1; mostraCaso(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  if (t.closest("#cc-indietro") || t.closest("#cc-torna")) { mostraElenco().catch(errore); window.scrollTo({ top: 0 }); }
});
