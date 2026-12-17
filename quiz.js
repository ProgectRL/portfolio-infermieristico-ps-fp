// Quiz del giorno (linee guida ERC 2025 / IRC): una domanda al giorno per tutti.
// Le soluzioni stanno nel database e arrivano solo dopo aver risposto (funzioni quiz_*).
// In modalita' demo le domande si leggono da quiz/domande.json e le risposte restano nel browser.
import { icona } from "./pro.js";

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mostra = (el, si) => { el.hidden = !si; };
const LETTERE = ["A", "B", "C", "D", "E", "F"];
const fmtData = (s) => String(s || "").split("-").reverse().join("/");
const linkSicuro = (u) => (/^https?:\/\//i.test(u || "") ? u : "");

let motore = null, profilo = null, sotto = "oggi", filtroRev = "tutte";

// ---------------------------------------------------------------------
// Motore: Supabase (funzioni rpc) oppure demo nel browser
// ---------------------------------------------------------------------
function motoreSupabase(rpc) {
  return {
    oggi: () => rpc("quiz_oggi"),
    rispondi: (scelta) => rpc("quiz_rispondi", { p_scelta: scelta }),
    storico: () => rpc("quiz_storico"),
    revisione: () => rpc("quiz_revisione"),
    approva: (id, si) => rpc("quiz_approva", { p_id: id, p_si: si }),
  };
}

function motoreDemo(ruolo) {
  const CH = "portfolio-demo-quiz-v1";
  let domande = null;
  const stato = () => JSON.parse(localStorage.getItem(CH) || '{"inizio":null,"approvate":[],"risposte":{}}');
  const salva = (s) => localStorage.setItem(CH, JSON.stringify(s));
  const oggiStr = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const giorni = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  async function carica() {
    if (!domande) domande = await (await fetch("quiz/domande.json", { cache: "no-cache" })).json();
    const s = stato(); if (!s.inizio) { s.inizio = oggiStr(); salva(s); }
    return s;
  }
  function idDelGiorno(s, g) {
    let ids = domande.filter((d) => s.approvate.includes(d.id)).map((d) => d.id);
    if (!ids.length && ruolo === "coordinatore") ids = domande.map((d) => d.id);
    return ids.length ? ids[giorni(s.inizio, g) % ids.length] : null;
  }
  const esito = (d, scelta) => ({ scelta, esatta: scelta === d.corretta, corretta: d.corretta, spiegazione: d.spiegazione,
    fonte: d.fonte, link: d.link, colleghi: { risposte: 1, esatte: scelta === d.corretta ? 1 : 0 } });
  async function oggi() {
    const s = await carica(); const g = oggiStr();
    const r = s.risposte[g];
    const id = r ? r.id : idDelGiorno(s, g);
    if (id == null) return { visibile: true, domanda: null };
    const d = domande.find((x) => x.id === id);
    const tutte = Object.values(s.risposte);
    return { visibile: true, giorno: g, numero_giorno: giorni(s.inizio, g) + 1,
      domanda: { id: d.id, area: d.area, testo: d.domanda, opzioni: d.opzioni, approvata: s.approvate.includes(d.id) },
      risposta: r ? esito(d, r.scelta) : null,
      miei: { risposte: tutte.length, esatte: tutte.filter((x) => x.esatta).length } };
  }
  return {
    oggi,
    async rispondi(scelta) {
      const s = await carica(); const g = oggiStr();
      if (!s.risposte[g]) {
        const id = idDelGiorno(s, g); const d = domande.find((x) => x.id === id);
        s.risposte[g] = { id, scelta, esatta: scelta === d.corretta }; salva(s);
      }
      return oggi();
    },
    async storico() {
      const s = await carica();
      return Object.entries(s.risposte).sort((a, b) => b[0].localeCompare(a[0])).map(([g, r]) => {
        const d = domande.find((x) => x.id === r.id);
        return { giorno: g, esatta: r.esatta, scelta: r.scelta, id: d.id, area: d.area, testo: d.domanda, opzioni: d.opzioni,
          corretta: d.corretta, spiegazione: d.spiegazione, fonte: d.fonte, link: d.link };
      });
    },
    async revisione() {
      const s = await carica();
      return { impostazioni: { data_inizio: s.inizio, aperto_a: ["coordinatore"] },
        domande: domande.map((d) => ({ id: d.id, area: d.area, testo: d.domanda, opzioni: d.opzioni, corretta: d.corretta,
          spiegazione: d.spiegazione, fonte: d.fonte, link: d.link, approvata: s.approvate.includes(d.id), risposte: 0, esatte: 0 })) };
    },
    async approva(id, si) {
      const s = await carica();
      const tutti = id == null ? domande.map((d) => d.id) : [id];
      s.approvate = si ? [...new Set([...s.approvate, ...tutti])] : s.approvate.filter((x) => !tutti.includes(x));
      salva(s);
    },
  };
}

// ---------------------------------------------------------------------
// Interfaccia
// ---------------------------------------------------------------------
// Chiamata al login: dice se mostrare la scheda e se la domanda di oggi e' ancora da fare
export async function statoQuiz({ demo, rpc, profilo: p }) {
  profilo = p;
  motore = demo ? motoreDemo(p.ruolo) : motoreSupabase(rpc);
  if (demo && p.ruolo !== "coordinatore") return { visibile: false };
  try {
    const o = await motore.oggi();
    return { visibile: !!o.visibile, daFare: !!(o.visibile && o.domanda && !o.risposta) };
  } catch { return { visibile: false }; }
}

export function apriQuiz() {
  mostra($("#qz-sotto-revisione"), profilo?.ruolo === "coordinatore");
  cambiaSotto(sotto);
}

function cambiaSotto(nome) {
  sotto = nome;
  document.querySelectorAll("#qz-sottoschede button").forEach((b) => b.classList.toggle("attiva", b.dataset.qz === nome));
  ["oggi", "storico", "revisione"].forEach((n) => mostra($(`#qz-${n}`), n === nome));
  $("#qz-errore").textContent = "";
  ({ oggi: caricaOggi, storico: caricaStorico, revisione: caricaRevisione })[nome]().catch((e) => { $("#qz-errore").textContent = e.message; });
}

function bloccoSoluzione(r, opzioni) {
  const perc = r.colleghi?.risposte ? Math.round((100 * r.colleghi.esatte) / r.colleghi.risposte) : null;
  const fonteLink = linkSicuro(r.link);
  return `<div class="qz-esito ${r.esatta ? "giusta" : "sbagliata"}">
      ${r.esatta ? `${icona("esatta", "✅")} Risposta esatta!` : `${icona("errata", "❌")} Risposta non corretta. Quella giusta è la <b>${LETTERE[r.corretta]}</b>: ${esc(opzioni[r.corretta])}`}
    </div>
    <div class="qz-spiegazione"><h3>Spiegazione</h3><p>${esc(r.spiegazione)}</p>
      <p class="qz-fonte"><b>Fonte:</b> ${esc(r.fonte)}${fonteLink ? ` <a href="${esc(fonteLink)}" target="_blank" rel="noopener">Apri la fonte</a>` : ""}</p>
    </div>
    ${perc !== null ? `<p class="nota">${r.colleghi.risposte === 1 ? "Oggi ha risposto 1 persona" : `Oggi hanno risposto ${r.colleghi.risposte} persone`}: ${perc}% di risposte esatte. Dati anonimi.</p>` : ""}`;
}

function opzioniHtml(opzioni, r, cliccabili) {
  return `<div class="qz-opzioni">${opzioni.map((o, i) => {
    let cl = "";
    if (r) cl = i === r.corretta ? "giusta" : i === r.scelta ? "sbagliata" : "spenta";
    return `<button class="qz-opzione ${cl}" data-scelta="${i}" ${cliccabili ? "" : "disabled"}>
      <span class="qz-lettera">${LETTERE[i]}</span><span>${esc(o)}</span></button>`;
  }).join("")}</div>`;
}

async function caricaOggi() {
  const box = $("#qz-oggi");
  box.innerHTML = `<p class="nota">Caricamento...</p>`;
  const o = await motore.oggi();
  if (!o.visibile) { box.innerHTML = `<p class="vuoto">Il quiz non è ancora disponibile.</p>`; return; }
  if (!o.domanda) { box.innerHTML = `<div class="card"><p class="vuoto">Nessuna domanda per oggi: le domande sono ancora in revisione.</p></div>`; return; }
  const d = o.domanda, r = o.risposta;
  box.innerHTML = `<div class="card">
    <div class="intestazione"><h2>Domanda del ${fmtData(o.giorno)}</h2>
      <span class="badge stato-nessuna">${esc(d.area)}</span></div>
    ${d.approvata === false ? `<p class="nota">${icona("attenzione", "⚠️", 15)} Domanda non ancora approvata: la vedi solo tu (revisione).</p>` : ""}
    <p class="qz-testo">${esc(d.testo)}</p>
    ${opzioniHtml(d.opzioni, r, !r)}
    ${r ? bloccoSoluzione(r, d.opzioni) : `<p class="nota">Una sola risposta al giorno: scegli con calma. Dopo la risposta vedrai spiegazione e fonte.</p>`}
    ${o.miei?.risposte ? `<p class="nota">Il tuo totale: ${o.miei.esatte} esatte su ${o.miei.risposte} risposte.</p>` : ""}
  </div>`;
  box.querySelectorAll(".qz-opzione:not([disabled])").forEach((b) => b.addEventListener("click", async () => {
    box.querySelectorAll(".qz-opzione").forEach((x) => { x.disabled = true; });
    try {
      await motore.rispondi(Number(b.dataset.scelta));
      mostra($("#qz-bollino"), false);
      await caricaOggi();
    } catch (e) { $("#qz-errore").textContent = e.message; box.querySelectorAll(".qz-opzione").forEach((x) => { x.disabled = false; }); }
  }));
}

async function caricaStorico() {
  const box = $("#qz-storico");
  box.innerHTML = `<p class="nota">Caricamento...</p>`;
  const v = await motore.storico();
  if (!v.length) { box.innerHTML = `<div class="card"><p class="vuoto">Non hai ancora risposto a nessuna domanda.</p></div>`; return; }
  const esatte = v.filter((x) => x.esatta).length;
  box.innerHTML = `<div class="card"><h2>Le mie risposte</h2>
    <p class="nota">${esatte} esatte su ${v.length}. Tocca una domanda per rivedere spiegazione e fonte.</p>
    ${v.map((x) => `<details class="qz-voce"><summary>${x.esatta ? icona("esatta", "✅", 16) : icona("errata", "❌", 16)} <b>${fmtData(x.giorno)}</b> · ${esc(x.testo)}</summary>
      ${opzioniHtml(x.opzioni, { corretta: x.corretta, scelta: x.scelta }, false)}
      ${bloccoSoluzione({ ...x, colleghi: null }, x.opzioni)}</details>`).join("")}
  </div>`;
}

async function caricaRevisione() {
  const box = $("#qz-revisione");
  box.innerHTML = `<p class="nota">Caricamento...</p>`;
  const { impostazioni: imp, domande } = await motore.revisione();
  const nApp = domande.filter((d) => d.approvata).length;
  const aperto = (imp?.aperto_a || []).length > 1;
  const lista = domande.filter((d) => filtroRev === "tutte" || (filtroRev === "approvate") === d.approvata);
  box.innerHTML = `<div class="card">
    <h2>Revisione delle domande</h2>
    <p class="nota">Approvate <b>${nApp} su ${domande.length}</b>. Il quiz di ogni giorno ruota solo tra le domande approvate.
      ${aperto ? "Il quiz è <b>aperto a tutti</b>." : "Periodo di prova: il quiz lo vedi <b>solo tu</b>."}
      Rotazione partita il ${fmtData(imp?.data_inizio)}.</p>
    <div class="filtri">
      <select id="qz-filtro">
        <option value="tutte">Tutte</option><option value="da">Da approvare</option><option value="approvate">Approvate</option>
      </select>
      <button class="secondario piccolo" id="qz-approva-tutte">Approva tutte</button>
      <button class="pericolo piccolo" id="qz-ritira-tutte">Ritira tutte</button>
    </div>
    ${lista.map((d) => `<div class="qz-rev ${d.approvata ? "approvata" : ""}">
      <div class="intestazione"><b>N. ${d.id} · ${esc(d.area)}</b>
        <label class="qz-check"><input type="checkbox" data-approva="${d.id}" ${d.approvata ? "checked" : ""}> Approvata</label></div>
      <p class="qz-testo">${esc(d.testo)}</p>
      <ol class="qz-rev-opzioni" type="A">${d.opzioni.map((o, i) => `<li class="${i === d.corretta ? "giusta" : ""}">${esc(o)}${i === d.corretta ? " ✔" : ""}</li>`).join("")}</ol>
      <p class="nota"><b>Spiegazione:</b> ${esc(d.spiegazione)}</p>
      <p class="nota"><b>Fonte:</b> ${esc(d.fonte)}</p>
      ${d.risposte ? `<p class="nota">Risposte finora: ${d.risposte}, esatte ${d.esatte}.</p>` : ""}
    </div>`).join("") || `<p class="vuoto">Nessuna domanda.</p>`}
  </div>`;
  $("#qz-filtro").value = filtroRev;
  $("#qz-filtro").addEventListener("change", (e) => { filtroRev = e.target.value; caricaRevisione(); });
  const tutte = async (si, bottone) => {
    if (bottone.dataset.conferma !== "1") { bottone.dataset.conferma = "1"; bottone.textContent = "Tocca di nuovo per confermare"; return; }
    await motore.approva(null, si); caricaRevisione();
  };
  $("#qz-approva-tutte").addEventListener("click", (e) => tutte(true, e.target).catch((x) => { $("#qz-errore").textContent = x.message; }));
  $("#qz-ritira-tutte").addEventListener("click", (e) => tutte(false, e.target).catch((x) => { $("#qz-errore").textContent = x.message; }));
  box.querySelectorAll("[data-approva]").forEach((c) => c.addEventListener("change", async () => {
    try { await motore.approva(Number(c.dataset.approva), c.checked); c.closest(".qz-rev").classList.toggle("approvata", c.checked); }
    catch (e) { c.checked = !c.checked; $("#qz-errore").textContent = e.message; }
  }));
}

document.addEventListener("click", (e) => {
  const b = e.target.closest("#qz-sottoschede button");
  if (b) cambiaSotto(b.dataset.qz);
});
