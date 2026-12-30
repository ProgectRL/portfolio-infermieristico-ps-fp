// Allenamento: sfida personale, separata dal quiz del giorno.
//  * Riconosci il ritmo: 10 tracciati al monitor (che scorre) o su carta, poi la scheda con la condotta ERC.
//  * Sopravvivenza: si parte con 1 vita (massimo 3), domande e tracciati sempre piu' difficili, ogni 25 esatte di fila si guadagna una vita.
//  * Livelli per area: ALS, SCA, Trauma, Ritmi; 3 livelli ciascuno, 10 domande, superato con 8 esatte.
//  * Premi 1-5 (strumenti, colori d'accento, cornici, gradi, temi): solo estetici, li vede solo chi li ha.
// Le soluzioni stanno nel database e arrivano solo dopo aver risposto (funzioni allen_*).
// Chi vede la sezione lo decide il database (all'inizio: coordinatore e referenti).
// In modalita' demo la sezione non compare: serve il database per le regole e le soluzioni.
import { icona, ic, stileProAttivo } from "./pro.js";
import { svgAvatar, copiaIcona } from "./avatars.js";

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mostra = (el, si) => { if (el) el.hidden = !si; };
const LETTERE = ["A", "B", "C", "D", "E", "F"];
const linkSicuro = (u) => (/^https?:\/\//i.test(u || "") ? u : "");
const html = document.documentElement;

const AREE = [
  { id: "ALS", nome: "ALS", descr: "Arresto cardiaco, BLS, aritmie peri-arresto e post-ROSC (ERC 2025)" },
  { id: "SCA", nome: "SCA", descr: "Sindromi coronariche acute (ESC 2023)" },
  { id: "TRAUMA", nome: "Trauma", descr: "Politrauma e arresto traumatico (ERC 2025, ETC, linee guida europee)" },
  { id: "RITMI", nome: "Ritmi", descr: "Tracciati: base, intermedi, avanzati" },
];
const NOME_LIVELLO = { 1: "Livello 1", 2: "Livello 2", 3: "Livello 3" };
const MODALITA = { ritmo: "Riconosci il ritmo", sopravvivenza: "Sopravvivenza", livello: "Livelli per area" };

let motore = null, io = null, stato = null, partita = null, esito = null, schede = null, premiDati = null;
let vistaTracciato = "monitor", animazione = null, osservaTema = null;

// ---------------------------------------------------------------------
// Dati statici (schede dei ritmi e grafica dei premi: nessuna soluzione dentro)
// ---------------------------------------------------------------------
async function caricaStatici() {
  if (!premiDati) premiDati = await (await fetch("allenamento/premi.json")).json();
  if (!schede) schede = await (await fetch("allenamento/schede.json")).json();
}
const tracciatiCache = new Map();
async function caricaTracciato(file) {
  if (!/^[0-9a-f]{8,32}$/.test(file || "")) throw new Error("Tracciato non valido");
  if (!tracciatiCache.has(file)) {
    const d = await (await fetch(`allenamento/tracciati/${file}.json`)).json();
    tracciatiCache.set(file, { fs: d.fs, mv: d.c.map((v) => v / 100) });
  }
  return tracciatiCache.get(file);
}

// ---------------------------------------------------------------------
// Avvio (al login)
// ---------------------------------------------------------------------
export async function statoAllenamento({ demo, rpc, profilo }) {
  io = profilo; partita = null; esito = null; stato = null; fermaMonitor();
  if (demo) { motore = null; applicaPremi(); return { visibile: false }; }
  motore = {
    stato: () => rpc("allen_stato"),
    inizia: (m, a, l) => rpc("allen_inizia", { p_modalita: m, p_area: a ?? null, p_livello: l ?? null }),
    prossima: (id) => rpc("allen_prossima", { p_partita: id }),
    rispondi: (id, s) => rpc("allen_rispondi", { p_partita: id, p_scelta: s }),
    abbandona: (id) => rpc("allen_abbandona", { p_partita: id }),
    scegli: (t, v) => rpc("allen_scegli", { p_tipo: t, p_valore: v ?? "" }),
    apriATutti: (si) => rpc("allen_apri_a_tutti", { p_si: si }),
  };
  try {
    stato = await motore.stato();
    if (stato?.visibile) await caricaStatici();
    applicaPremi(); // anche per togliere i colori di chi era collegato prima su questo telefono
    return { visibile: !!stato?.visibile };
  } catch { stato = null; applicaPremi(); return { visibile: false }; }
}

const errore = (e) => { $("#al-errore").textContent = e?.message || String(e); };

export function apriAllenamento() {
  $("#al-errore").textContent = "";
  if (partita) { disegnaGioco(); return; }
  mostraHome().catch(errore);
}

// =====================================================================
// Pagina principale della sezione
// =====================================================================
async function mostraHome() {
  fermaMonitor(); partita = null; esito = null;
  mostra($("#al-gioco"), false);
  const box = $("#al-home");
  mostra(box, true);
  if (!stato) box.innerHTML = `<p class="nota">Caricamento...</p>`;
  stato = await motore.stato();
  await caricaStatici();
  applicaPremi();
  const s = stato.statistiche || {};
  const tutti = (stato.aperto_a || []).includes("infermiere");
  const inCorso = (m) => (stato.in_corso || []).find((p) => p.modalita === m);
  const pr = inCorso("ritmo"), ps = inCorso("sopravvivenza"), pl = inCorso("livello");
  box.innerHTML = `
    ${stato.coordinatore ? `<div class="card cc-apertura"><p class="nota"><span>${tutti
      ? "L'allenamento è <b>aperto a tutti</b>: lo vedono anche gli infermieri."
      : "Periodo di prova: la sezione la vedete <b>solo tu e i referenti</b>."}</span>
      <button class="${tutti ? "pericolo" : "secondario"} piccolo" id="al-btn-apertura" data-si="${tutti ? "0" : "1"}">
      ${tutti ? "Riporta a coordinatore e referenti" : "Apri a tutti gli infermieri"}</button></p></div>` : ""}
    <div class="card">
      <h2>Allenamento</h2>
      <p class="nota">Sfida personale con le linee guida: risultati, record e premi li vedi <b>solo tu</b>. Nessun limite di tempo,
        nessuna classifica. Puoi interrompere quando vuoi (ti chiamano in sala?) e riprendere dopo.</p>
      <div class="riepilogo al-numeri">
        ${tessera("Allenamenti completati", s.completati)}
        ${tessera("Risposte esatte", s.esatte, gradoAttuale(s.esatte))}
        ${tessera("Tracciati riconosciuti", s.tracciati, `${s.ritmi_distinti || 0} ritmi diversi su ${schede.length}`)}
        ${tessera("Record Sopravvivenza", s.record)}
      </div>
    </div>

    <div class="card al-modalita">
      <div class="al-mod-testa">${ic("ecg", 22)}<h2>Riconosci il ritmo</h2></div>
      <p class="nota">10 tracciati, come al monitor: la striscia scorre e scegli il ritmo. Dopo ogni risposta trovi la scheda con
        i criteri per riconoscerlo e la condotta ERC 2025. Tracciati simulati e reali (PhysioNet).</p>
      <div class="azioni">
        ${pr ? `<button data-al-riprendi="${pr.id}">${icona("play", "▶️", 16)} Riprendi (${pr.risposte} di 10)</button>
          <button class="secondario" data-al-inizia="ritmo">Ricomincia da capo</button>`
        : `<button data-al-inizia="ritmo">${icona("play", "▶️", 16)} Inizia</button>`}
      </div>
    </div>

    <div class="card al-modalita">
      <div class="al-mod-testa">${ic("cuore", 22)}<h2>Sopravvivenza</h2></div>
      <p class="nota">Parti con 1 vita (al massimo puoi averne 3). Domande e tracciati uno dopo l'altro, dai più semplici ai più difficili.
        Ogni errore toglie una vita e mostra subito la spiegazione; ogni 25 esatte di fila ne guadagni una.
        Lo scopo è battere il tuo record${s.record ? ` (oggi <b>${s.record}</b>)` : ""}.</p>
      <div class="azioni">
        ${ps ? `<button data-al-riprendi="${ps.id}">${icona("play", "▶️", 16)} Riprendi (${ps.punti} punti, ${ps.vite} ${ps.vite === 1 ? "vita" : "vite"})</button>
          <button class="secondario" data-al-inizia="sopravvivenza">Nuova partita</button>`
        : `<button data-al-inizia="sopravvivenza">${icona("play", "▶️", 16)} Inizia</button>`}
      </div>
    </div>

    <div class="card al-modalita">
      <div class="al-mod-testa">${ic("livelli", 22)}<h2>Livelli per area</h2></div>
      <p class="nota">Tre livelli per area, 10 domande ciascuno: si supera con almeno 8 esatte e si apre il livello dopo.
        Superare i livelli sblocca strumenti, cornici e temi.</p>
      ${pl ? `<p class="avviso">Hai un livello in corso: ${esc(nomeArea(pl.area))}, livello ${pl.livello} (${pl.risposte} di 10).
        <button class="piccolo" data-al-riprendi="${pl.id}">Riprendi</button></p>` : ""}
      <div class="al-livelli">${AREE.map((a) => rigaArea(a)).join("")}</div>
    </div>

    ${cardPremi()}

    <div class="card">
      <details class="al-dettagli"><summary>${icona("biblioteca", "📖", 18)} Ripassa le schede dei ritmi (${schede.length})</summary>
        ${raggruppa(schede).map(([g, l]) => `<h3 class="al-gruppo">${esc(g)}</h3>${l.map((x) => `<details class="qz-voce"><summary>${esc(x.nome)}</summary>${htmlScheda(x)}</details>`).join("")}`).join("")}
      </details>
      <details class="al-dettagli"><summary>${icona("nota", "ℹ️", 18)} Fonti e licenze</summary>
        <p class="nota">Domande: le 100 del quiz del giorno (ERC Guidelines 2025, recepite da IRC) e altre 100 su ESC 2023 per le sindromi coronariche
          acute, ERC 2025 e linee guida europee sul politrauma, validate dal coordinatore. Ogni spiegazione riporta la sua fonte.</p>
        <p class="nota">Condotta nelle schede dei ritmi: ERC Guidelines 2025 Advanced Life Support, traduzione italiana IRC, capitolo 5
          (pagine indicate in ogni scheda). Riassunti con parole nostre, senza riprodurre figure o testo delle linee guida.</p>
        <p class="nota">${esc(premiDati.attribuzione_tracciati)}</p>
        <p class="nota">Moody GB, Mark RG. IEEE Eng Med Biol 2001;20(3):45-50 · Greenwald SD, MIT 1986 · Nolle FM et al., Computers in Cardiology 1986;13:515-518 ·
          Goldberger AL et al. PhysioNet. <a href="https://opendatacommons.org/licenses/by/1-0/" target="_blank" rel="noopener">Licenza ODC-By 1.0</a>.</p>
        <p class="nota">Materiale didattico: non sostituisce i corsi certificati né i protocolli aziendali.</p>
      </details>
    </div>`;
}

const tessera = (nome, n, det = "") => `<div class="tessera"><div class="nome">${esc(nome)}</div><div class="numero">${Number(n) || 0}</div>${det ? `<div class="dettaglio">${esc(det)}</div>` : ""}</div>`;
const nomeArea = (id) => AREE.find((a) => a.id === id)?.nome || id;
function gradoAttuale(esatte) {
  const g = premiDati.definizioni.filter((d) => d.categoria === "gradi");
  const prossimo = g.find((d) => (esatte || 0) < d.soglia);
  const fatti = g.filter((d) => (esatte || 0) >= d.soglia);
  const att = fatti.length ? fatti[fatti.length - 1].nome : "Nessun grado";
  return prossimo ? `${att} · prossimo a ${prossimo.soglia}` : att;
}
function raggruppa(l) {
  const m = new Map();
  l.forEach((x) => { if (!m.has(x.gruppo)) m.set(x.gruppo, []); m.get(x.gruppo).push(x); });
  return [...m.entries()];
}

function rigaArea(a) {
  const superati = (stato.livelli || []).filter((l) => l.area === a.id).map((l) => l.livello);
  const n = a.id === "RITMI" ? null : stato.voci?.[a.id];
  return `<div class="al-area">
    <div><b>${esc(a.nome)}</b><div class="nota">${esc(a.descr)}${n ? ` · ${n} domande` : ""}</div></div>
    <div class="al-liv-pulsanti">${[1, 2, 3].map((l) => {
      const fatto = superati.includes(l), aperto = l === 1 || superati.includes(l - 1);
      return `<button class="al-liv ${fatto ? "superato" : aperto ? "aperto" : "chiuso"}" ${aperto ? "" : "disabled"}
        data-al-livello="${a.id}:${l}" title="${fatto ? "Superato: puoi rifarlo" : aperto ? "Disponibile" : `Prima supera il livello ${l - 1}`}">
        ${fatto ? icona("spunta", "✓", 15) : aperto ? "" : icona("lucchetto", "🔒", 14)}<span>${l}</span></button>`;
    }).join("")}</div>
  </div>`;
}

// =====================================================================
// Premi
// =====================================================================
function svgPremio(id, dim) {
  if (!premiDati || !id) return "";
  const [cat, nome] = id.split(":");
  const elenco = cat === "strumento" ? premiDati.strumenti : cat === "grado" ? premiDati.gradi : [];
  const p = elenco.find((x) => x.id === (cat === "grado" ? `grado-${nome}` : nome));
  return p ? p.svg.replace("<svg ", `<svg class="avatar" width="${dim}" height="${dim}" role="img" aria-label="${esc(p.nome)}" `) : "";
}

let nCornice = 0;
function conCornice(interno, cornice, dim) {
  const c = premiDati?.cornici?.[String(cornice || "").replace("cornice:", "")];
  if (!c) return interno;
  const id = `alc${++nCornice}`;
  const stop = c.stop.map((s, i) => `<stop offset="${(i / (c.stop.length - 1)).toFixed(2)}" stop-color="${s}"/>`).join("");
  const dentro = interno.replace(/^<svg([^>]*?)\swidth="[^"]*"\sheight="[^"]*"/, '<svg$1 width="100" height="100"');
  const oro = cornice.endsWith("oro");
  const stelle = oro ? `<g fill="#fbe6a6" stroke="#7c5a10" stroke-width=".6">${[[40, 90, 1], [50, 91.4, 1.15], [60, 90, 1]].map(([x, y, k]) =>
    `<polygon transform="translate(${x} ${y + 2.6 * k}) scale(${k})" points="0,-2.6 .85,-.56 3.04,-.39 1.37,1.04 1.88,3.19 0,2.04 -1.88,3.19 -1.37,1.04 -3.04,-.39 -.85,-.56"/>`).join("")}</g>` : "";
  // Luccichio in alto a destra: solo argento e oro (animato in style.css)
  const luce = cornice.endsWith("bronzo") ? "" : `<g transform="translate(82 18)"><g class="luccichio">
    <circle r="9" fill="#fff" opacity=".35"/>
    <path d="M0-17C1.6-4.5 4.5-1.6 17 0 4.5 1.6 1.6 4.5 0 17-1.6 4.5-4.5 1.6-17 0-4.5-1.6-1.6-4.5 0-17Z" fill="#fff" stroke="${oro ? "#b98a25" : "#7f93ab"}" stroke-width="1.2" stroke-linejoin="round"/></g></g>`;
  return `<svg class="avatar con-cornice" width="${dim}" height="${dim}" viewBox="0 0 100 100" role="img" aria-label="Icona con cornice ${esc(c.nome)}">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${stop}</linearGradient></defs>
    <g transform="translate(8 8) scale(.84)">${dentro}</g>
    <circle cx="50" cy="50" r="46.5" fill="none" stroke="url(#${id})" stroke-width="7"/>
    ${cornice.endsWith("bronzo") ? "" : `<circle cx="50" cy="50" r="42.2" fill="none" stroke="url(#${id})" stroke-width="1"/>`}${stelle}${luce}</svg>`;
}

// L'icona in alto a destra: premio scelto (o icona normale) con l'eventuale cornice. Solo per chi l'ha scelto.
export function applicaPremi() {
  applicaAspetto();
  if (!io) return;
  const sc = (stato?.visibile && stato.scelte) || {};
  let s = sc.icona && svgPremio(sc.icona, 34) || svgAvatar(io.avatar, 34);
  if (sc.cornice) s = conCornice(s, sc.cornice, 34);
  $("#btn-avatar").innerHTML = s;
  const menu = document.querySelector(".pro-menu-btn:not(.pro-prova-btn)");
  if (menu) menu.innerHTML = copiaIcona(s);
}

// Colore d'accento e tema speciale: variabili CSS sullo stile professionale
const VARIABILI = { sfondo: "--sfondo", superficie: "--superficie", superficie2: "--superficie-2", testo: "--testo", testo2: "--testo-2",
  bordo: "--bordo", primario: "--primario", su_primario: "--su-primario", accento: "--accento", accento_bg: "--accento-bg",
  emergenza: "--emergenza", verde: "--verde", verde_bg: "--verde-bg", giallo: "--giallo", giallo_bg: "--giallo-bg",
  testata: "--al-testata", striscia: "--al-striscia" };
const luminanza = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
function sistemaScuro() {
  const t = html.dataset.tema || "auto";
  return t === "scuro" || (t === "auto" && !!window.matchMedia?.("(prefers-color-scheme: dark)").matches);
}
function applicaAspetto() {
  if (!osservaTema) {
    osservaTema = new MutationObserver(() => applicaAspetto());
    window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", () => applicaAspetto());
  }
  osservaTema.disconnect(); // le modifiche fatte qui non devono richiamare questa funzione
  impostaAspetto();
  osservaTema.observe(html, { attributes: true, attributeFilter: ["data-tema", "class"] });
}
function impostaAspetto() {
  const st = html.style;
  const avevaTema = html.classList.contains("al-tema");
  [...Object.values(VARIABILI), "--rosso-bg", "color-scheme"].forEach((p) => st.removeProperty(p));
  if (html.classList.contains("al-tema")) html.classList.remove("al-tema");
  if (html.classList.contains("al-striscia")) html.classList.remove("al-striscia");
  const sc = (stato?.visibile && stato.scelte) || {};
  const meta = document.querySelector('meta[name="theme-color"]');
  if (avevaTema && meta) meta.content = stileProAttivo() ? (sistemaScuro() ? "#0b1220" : "#0f2a44") : "#1f4e79";
  if (!premiDati || !io || !stileProAttivo() || (!sc.tema && !sc.accento)) return;
  let scuro = sistemaScuro();
  const tema = sc.tema && premiDati.temi.find((t) => `tema:${t.id}` === sc.tema);
  if (tema) {
    Object.entries(tema.colori).forEach(([k, v]) => VARIABILI[k] && st.setProperty(VARIABILI[k], v));
    scuro = luminanza(tema.colori.sfondo) < 0.2;
    st.setProperty("--rosso-bg", scuro ? "#3a1a20" : "#fdecee");
    st.setProperty("color-scheme", scuro ? "dark" : "light");
    html.classList.add("al-tema");
    if (tema.colori.striscia) html.classList.add("al-striscia");
    if (meta) meta.content = tema.colori.testata;
  }
  const acc = sc.accento && premiDati.accenti.find((a) => a.id === sc.accento);
  if (acc) { st.setProperty("--accento", scuro ? acc.scuro : acc.chiaro); st.setProperty("--accento-bg", scuro ? acc.scuro_bg : acc.chiaro_bg); }
}

function cardPremi() {
  const s = stato.statistiche || {};
  const miei = new Set(stato.premi || []);
  const sc = stato.scelte || {};
  const def = (id) => premiDati.definizioni.find((d) => d.id === id);
  const avanzamento = (d) => {
    const v = Math.min(Number(s[d.stat]) || 0, d.soglia);
    return `<div class="al-barra" title="${v} su ${d.soglia}"><span style="width:${Math.round((100 * v) / d.soglia)}%"></span></div>
      <small class="nota">${esc(d.come)}${d.stat.startsWith("liv") ? "" : ` · ${v}/${d.soglia}`}</small>`;
  };
  const tile = (id, grafica, scelto, tipo) => {
    const d = def(id), ok = miei.has(id);
    return `<div class="al-premio ${ok ? "sbloccato" : "bloccato"}${scelto ? " scelto" : ""}">
      <div class="al-premio-grafica">${grafica}${ok ? "" : `<span class="al-lucchetto">${icona("lucchetto", "🔒", 14)}</span>`}</div>
      <b>${esc(d.nome.replace(/^(Cornice|Tema) /, ""))}</b>
      ${ok ? (tipo ? `<button class="${scelto ? "" : "secondario"} piccolo" data-al-scegli="${tipo}" data-valore="${scelto ? "" : id}">${scelto ? "In uso · togli" : "Usa"}</button>` : "")
        : avanzamento(d)}
    </div>`;
  };
  const base = svgAvatar(io.avatar, 56);
  const accOk = miei.has("accenti");
  return `<div class="card">
    <div class="intestazione"><h2>${icona("trofeo", "🏆", 20)} I miei premi</h2><span class="nota">${miei.size} di ${premiDati.definizioni.length}</span></div>
    <p class="nota">Solo estetici e solo per te<span class="no-ospite">: i colleghi continuano a vedere la tua icona normale</span>. Un premio sbloccato non si perde mai
      e lo puoi spegnere quando vuoi.</p>

    <h3 class="al-gruppo">Strumenti <small class="nota">come icona in alto</small></h3>
    <div class="al-premi">${premiDati.strumenti.map((p) => tile(`strumento:${p.id}`, svgPremio(`strumento:${p.id}`, 56), sc.icona === `strumento:${p.id}`, "icona")).join("")}</div>

    <h3 class="al-gruppo">Gradi <small class="nota">risposte esatte in totale; la stessa domanda nello stesso giorno conta una volta</small></h3>
    <div class="al-premi">${premiDati.gradi.map((p, i) => tile(`grado:${i + 1}`, svgPremio(`grado:${i + 1}`, 56), sc.icona === `grado:${i + 1}`, "icona")).join("")}</div>

    <h3 class="al-gruppo">Cornici <small class="nota">attorno alla tua icona</small></h3>
    <div class="al-premi">${["bronzo", "argento", "oro"].map((c) => tile(`cornice:${c}`, conCornice(base, `cornice:${c}`, 56), sc.cornice === `cornice:${c}`, "cornice")).join("")}</div>

    <h3 class="al-gruppo">Colore d'accento</h3>
    ${accOk ? `<div class="al-colori">${premiDati.accenti.map((a) => {
      const attivo = (sc.accento || "blu") === a.id;
      return `<button class="al-colore${attivo ? " scelto" : ""}" data-al-scegli="accento" data-valore="${a.id === "blu" ? "" : a.id}"
        aria-pressed="${attivo}" title="${esc(a.nome)}"><span style="background:${a.chiaro}"></span><span style="background:${a.scuro}"></span><small>${esc(a.nome.replace(" (attuale)", ""))}</small></button>`;
    }).join("")}</div>` : `<div class="al-premio bloccato al-largo"><div class="al-colori anteprima">${premiDati.accenti.map((a) => `<span style="background:${a.chiaro}"></span>`).join("")}</div>${avanzamento(def("accenti"))}</div>`}

    <h3 class="al-gruppo">Temi speciali <small class="nota">sostituiscono chiaro/scuro finché sono attivi</small></h3>
    <div class="al-premi al-temi">${premiDati.temi.map((t) => tile(`tema:${t.id}`, `<div class="al-tema-anteprima" style="background:${t.colori.sfondo}">
        <i style="background:${t.colori.testata};${t.colori.striscia ? `border-bottom:3px solid ${t.colori.striscia}` : ""}"></i>
        <i style="background:${t.colori.superficie};border:1px solid ${t.colori.bordo}"><b style="background:${t.colori.accento}"></b></i>
        <i style="background:${t.colori.primario}"></i></div>`, sc.tema === `tema:${t.id}`, "tema")).join("")}</div>
    ${stileProAttivo() ? "" : `<p class="nota">Colori e temi si vedono solo con lo stile nuovo.</p>`}
  </div>`;
}

function htmlNuoviPremi(ids) {
  if (!ids?.length) return "";
  return `<div class="al-nuovi">${ids.map((id) => {
    const d = premiDati.definizioni.find((x) => x.id === id);
    const g = id.startsWith("strumento:") || id.startsWith("grado:") ? svgPremio(id, 44)
      : id.startsWith("cornice:") ? conCornice(svgAvatar(io.avatar, 44), id, 44) : icona("trofeo", "🏆", 30);
    return `<div class="al-nuovo">${g}<div><b>Premio sbloccato: ${esc(d?.nome || id)}</b><small class="nota">${esc(d?.come || "")}. Lo trovi in «I miei premi».</small></div></div>`;
  }).join("")}</div>`;
}

// =====================================================================
// Gioco
// =====================================================================
async function inizia(modalita, area, livello) {
  $("#al-errore").textContent = "";
  partita = await motore.inizia(modalita, area, livello);
  esito = null;
  disegnaGioco();
  window.scrollTo({ top: 0 });
}
async function riprendi(id) {
  $("#al-errore").textContent = "";
  partita = await motore.prossima(id);
  esito = null;
  disegnaGioco();
  window.scrollTo({ top: 0 });
}

function testaGioco(p) {
  const titolo = p.modalita === "livello" ? `${nomeArea(p.area)} · ${NOME_LIVELLO[p.livello]}` : MODALITA[p.modalita];
  let info = "";
  if (p.modalita === "sopravvivenza") {
    const rec = stato?.statistiche?.record || 0;
    info = `<div class="al-vite" aria-label="${p.vite} ${p.vite === 1 ? "vita" : "vite"} su 3">${[0, 1, 2].map((i) => `<span class="${i < p.vite ? "piena" : "vuota"}">${icona("cuore", i < p.vite ? "❤️" : "🤍", 22)}</span>`).join("")}</div>
      <div class="al-punti"><b>${p.punti}</b><small>punti · record ${Math.max(rec, p.punti)}</small></div>
      ${p.vite < 3 ? `<div class="al-punti"><b>${(p.serie || 0) % 25}/25</b><small>di fila per +1 vita</small></div>` : ""}`;
  } else {
    const n = p.risposte + (p.stato === "in_corso" && p.voce ? 1 : 0);
    info = `<div class="al-punti"><b>${Math.min(n, 10)}<small>/10</small></b><small>${p.punti} ${p.punti === 1 ? "esatta" : "esatte"}${p.modalita === "livello" ? " · servono 8" : ""}</small></div>`;
  }
  return `<div class="al-testa-gioco">
    <button class="link" id="al-interrompi">‹ ${p.stato === "in_corso" ? "Interrompi" : "Allenamento"}</button>
    <span class="al-titolo-gioco">${esc(titolo)}</span>
  </div>
  <div class="al-stato-gioco">${info}</div>
  ${p.modalita !== "sopravvivenza" ? `<div class="cc-passi">${Array.from({ length: 10 }, (_, i) => `<span class="${i < p.risposte ? (i < (p._esiti || []).length ? (p._esiti[i] ? "giusta" : "sbagliata") : "fatta") : i === p.risposte && p.stato === "in_corso" ? "attuale" : ""}"></span>`).join("")}</div>` : ""}`;
}

function htmlScheda(s) {
  if (!s) return "";
  return `<div class="al-scheda">
    <h4>Come si riconosce</h4><ul>${s.criteri.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>
    ${s.trappole?.length ? `<h4>Attenzione</h4><ul>${s.trappole.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}
    <h4>Cosa fare</h4><p>${esc(s.condotta)}</p>
    <p class="qz-fonte">Fonte: ${esc(s.fonte)}</p>
  </div>`;
}

function disegnaGioco() {
  fermaMonitor();
  mostra($("#al-home"), false);
  const box = $("#al-gioco");
  mostra(box, true);
  const p = partita, v = p.voce, e = esito;
  let h = testaGioco(p);
  if (e && e._voce) {
    // voce appena risposta
    const vv = e._voce;
    h += `<div class="card al-voce">${corpoVoce(vv)}
      <div class="qz-opzioni">${vv.opzioni.map((o, j) => {
        const cl = j === e.giusta ? "giusta" : j === e.scelta ? "sbagliata" : "spenta";
        return `<button class="qz-opzione ${cl}" disabled><span class="qz-lettera">${LETTERE[j]}</span><span>${esc(o)}</span></button>`;
      }).join("")}</div>
      <div class="qz-esito ${e.corretta ? "giusta" : "sbagliata"}">${e.corretta ? `${icona("esatta", "✅")} Esatto!` : `${icona("errata", "❌")} Non è questa: la risposta giusta è la <b>${LETTERE[e.giusta]}</b>.`}
        ${p.modalita === "sopravvivenza" && !e.corretta ? ` Perdi una vita.` : ""}
        ${e.vita_recuperata ? `<br>${icona("cuore", "❤️", 16)} 25 esatte di fila: guadagni una vita!` : ""}</div>
      ${e.tipo === "ritmo" ? spiegazioneRitmo(e) : `<div class="qz-spiegazione"><h3>Spiegazione</h3><p>${esc(e.spiegazione)}</p>
        <p class="qz-fonte">Fonte: ${esc(e.fonte)}${linkSicuro(e.link) ? ` · <a href="${esc(linkSicuro(e.link))}" target="_blank" rel="noopener">apri</a>` : ""}</p></div>`}
      ${htmlNuoviPremi(e.nuovi_premi)}
      <div class="azioni">${p.stato === "in_corso" ? `<button id="al-avanti">Avanti ${icona("freccia", "›", 16)}</button>` : `<button id="al-risultato">Vedi il risultato ${icona("freccia", "›", 16)}</button>`}</div>
    </div>`;
  } else if (p.stato !== "in_corso") {
    h += risultato(p);
  } else if (v) {
    h += `<div class="card al-voce">${corpoVoce(v)}
      <div class="qz-opzioni">${v.opzioni.map((o, j) => `<button class="qz-opzione" data-al-scelta="${j}"><span class="qz-lettera">${LETTERE[j]}</span><span>${esc(o)}</span></button>`).join("")}</div>
      <p class="nota">Nessun limite di tempo: ragiona con calma.</p>
    </div>`;
  }
  box.innerHTML = h;
  const voce = e?._voce || (p.stato === "in_corso" ? v : null);
  if (voce?.tipo === "ritmo") avviaTracciato(voce).catch(errore);
}

function corpoVoce(v) {
  if (v.tipo === "ritmo") {
    return `<p class="al-contesto">${icona("utente", "🧑‍⚕️", 16)} ${esc(v.contesto)}</p>
      <div class="al-monitor-box">
        <div class="al-vista">${["monitor", "carta"].map((k) => `<button class="${vistaTracciato === k ? "attiva" : ""}" data-al-vista="${k}">${k === "monitor" ? "Monitor" : "Striscia su carta"}</button>`).join("")}</div>
        <div class="al-monitor ${vistaTracciato}"><canvas id="al-canvas"></canvas>
          ${vistaTracciato === "monitor" ? `<div class="al-fc"><small>FC</small><b>${v.fc ? esc(v.fc) : "---"}</b></div><small class="al-deriv">II · 25 mm/s · 10 mm/mV</small>` : ""}</div>
      </div>
      <p class="qz-testo">Che ritmo è?</p>`;
  }
  return `${v.area ? `<span class="badge stato-nessuna">${esc(v.area)}</span>` : ""}<p class="qz-testo">${esc(v.domanda)}</p>`;
}

function spiegazioneRitmo(e) {
  const s = schede.find((x) => x.codice === e.scheda);
  return `<div class="qz-spiegazione">
    <h3>${esc(e.ritmo || s?.nome)}</h3>
    ${e.misure ? `<p class="nota">Su questo tracciato: ${esc(e.misure)}.</p>` : ""}
    ${htmlScheda(s)}
    <p class="qz-fonte">${esc(e.origine)}${e.nota ? ` ${esc(e.nota)}` : ""}</p>
  </div>`;
}

function risultato(p) {
  const s = stato?.statistiche || {};
  let titolo = "", testo = "", azioni = "";
  if (p.modalita === "sopravvivenza") {
    const nuovo = p._nuovoRecord;
    titolo = nuovo ? `${icona("trofeo", "🏆", 22)} Nuovo record: ${p.punti}!` : `Partita finita: ${p.punti} ${p.punti === 1 ? "punto" : "punti"}`;
    testo = nuovo ? `Il record precedente era ${p._recordPrima || 0}.` : `Il tuo record è ${Math.max(s.record || 0, p.punti)}.`;
    azioni = `<button data-al-inizia="sopravvivenza">Gioca ancora</button>`;
  } else if (p.modalita === "livello") {
    titolo = p.superato ? `${icona("esatta", "✅", 22)} Livello superato: ${p.punti} su 10` : `${p.punti} su 10: livello non superato`;
    testo = p.superato ? (p.livello < 3 ? `Si è aperto il livello ${p.livello + 1} di ${nomeArea(p.area)}.` : `Hai completato tutti i livelli di ${nomeArea(p.area)}.`)
      : "Servono almeno 8 esatte. Rileggi le spiegazioni e riprova quando vuoi: le domande cambiano ogni volta.";
    azioni = p.superato && p.livello < 3 ? `<button data-al-livello="${p.area}:${p.livello + 1}">Vai al livello ${p.livello + 1}</button>
      <button class="secondario" data-al-livello="${p.area}:${p.livello}">Rifai questo livello</button>`
      : `<button data-al-livello="${p.area}:${p.livello}">Riprova</button>`;
  } else {
    titolo = `${p.punti} tracciati riconosciuti su 10`;
    testo = p.punti >= 9 ? "Ottimo occhio." : p.punti >= 7 ? "Buon risultato." : "Ripassa le schede dei ritmi e riprova.";
    azioni = `<button data-al-inizia="ritmo">Altri 10 tracciati</button>`;
  }
  return `<div class="card al-risultato"><h2>${titolo}</h2><p>${esc(testo)}</p>
    ${htmlNuoviPremi(p._premi)}
    <div class="azioni">${azioni}<button class="secondario" id="al-torna">Torna all'allenamento</button></div></div>`;
}

async function rispondi(scelta, bottone) {
  const card = bottone.closest(".al-voce");
  card.querySelectorAll(".qz-opzione").forEach((x) => { x.disabled = true; });
  try {
    const voce = partita.voce;
    const e = await motore.rispondi(partita.id, scelta);
    const esiti = [...(partita._esiti || []), e.corretta];
    const premi = [...(partita._premi || []), ...(e.nuovi_premi || [])];
    partita = { ...e.partita, _esiti: esiti, _premi: premi, _nuovoRecord: e.nuovo_record, _recordPrima: e.record_prima };
    esito = { ...e, _voce: voce };
    if (partita.stato !== "in_corso" || e.nuovi_premi?.length) {
      motore.stato().then((s) => { stato = s; applicaPremi(); }).catch(() => {});
    }
    disegnaGioco();
    $("#al-gioco .qz-esito")?.scrollIntoView({ behavior: "smooth", block: "center" });
  } catch (x) {
    errore(x);
    card.querySelectorAll(".qz-opzione").forEach((b) => { b.disabled = false; });
  }
}

async function avanti() {
  const extra = { _esiti: partita._esiti, _premi: partita._premi };
  partita = { ...(await motore.prossima(partita.id)), ...extra };
  esito = null;
  disegnaGioco();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// =====================================================================
// Tracciato: monitor che scorre oppure striscia su carta millimetrata
// =====================================================================
function fermaMonitor() { if (animazione) cancelAnimationFrame(animazione); animazione = null; }

async function avviaTracciato(v) {
  const dati = await caricaTracciato(v.file);
  const cv = $("#al-canvas");
  if (!cv) return;
  if (vistaTracciato === "carta") disegnaCarta(cv, dati); else disegnaMonitor(cv, dati);
}

function preparaCanvas(cv, h) {
  const dpr = window.devicePixelRatio || 1;
  const w = cv.parentElement.clientWidth;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  cv.style.width = `${w}px`; cv.style.height = `${h}px`;
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

function disegnaMonitor(cv, { fs, mv }) {
  const { ctx, w, h } = preparaCanvas(cv, 170);
  const sec = w < 520 ? 4 : 6;                // secondi visibili sullo schermo
  const pxs = w / sec, pxmv = pxs * 0.4;      // 25 mm/s e 10 mm/mV: 1 mV = 0,4 s in orizzontale
  const base = h * 0.58, varco = 14, N = mv.length;
  const SFONDO = "#05080d", TRACCIA = "#4fd1a0";
  ctx.fillStyle = SFONDO; ctx.fillRect(0, 0, w, h);
  ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.strokeStyle = TRACCIA;
  const fermo = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const y = (k) => Math.max(4, Math.min(h - 4, base - mv[k % N] * pxmv));
  const x = (k) => ((k / fs) % sec) * pxs;
  if (fermo) { // niente animazione: schermo pieno fermo
    ctx.beginPath();
    for (let k = 0; k < sec * fs; k++) (k ? ctx.lineTo(x(k), y(k)) : ctx.moveTo(x(k), y(k)));
    ctx.stroke(); return;
  }
  let t0 = null, ultimo = 0;
  const passo = (ora) => {
    if (!document.body.contains(cv)) { animazione = null; return; }
    if (t0 === null) t0 = ora;
    const fino = Math.floor(((ora - t0) / 1000) * fs);
    if (fino > ultimo) {
      const xa = x(ultimo), xb = x(fino);
      ctx.fillStyle = SFONDO; // cancella davanti al cursore, come i monitor veri
      if (xb >= xa) ctx.fillRect(xa + 1, 0, xb - xa + varco, h);
      else { ctx.fillRect(xa + 1, 0, w - xa, h); ctx.fillRect(0, 0, xb + varco, h); }
      ctx.beginPath(); ctx.moveTo(xa, y(ultimo));
      for (let k = ultimo + 1; k <= fino; k++) {
        if (x(k) < x(k - 1)) ctx.moveTo(x(k), y(k)); else ctx.lineTo(x(k), y(k));
      }
      ctx.stroke();
      ultimo = fino;
    }
    animazione = requestAnimationFrame(passo);
  };
  fermaMonitor();
  animazione = requestAnimationFrame(passo);
}

function disegnaCarta(cv, { fs, mv }) {
  const righe = 2, durata = mv.length / fs, secRiga = durata / righe;
  const wDisp = cv.parentElement.clientWidth;
  const pxmm = wDisp / (secRiga * 25);         // 25 mm/s
  const hRiga = 30 * pxmm;                      // 3 cm per riga
  const { ctx, w, h } = preparaCanvas(cv, Math.round(hRiga * righe + 18));
  ctx.fillStyle = "#fff7f7"; ctx.fillRect(0, 0, w, h);
  const linee = (passoMm, colore, sp) => {
    if (passoMm * pxmm < 3) return;
    ctx.strokeStyle = colore; ctx.lineWidth = sp; ctx.beginPath();
    for (let xx = 0; xx <= w + 0.5; xx += passoMm * pxmm) { ctx.moveTo(xx, 0); ctx.lineTo(xx, hRiga * righe); }
    for (let yy = 0; yy <= hRiga * righe + 0.5; yy += passoMm * pxmm) { ctx.moveTo(0, yy); ctx.lineTo(w, yy); }
    ctx.stroke();
  };
  linee(1, "#f6d3d3", 0.5); linee(5, "#e9a3a3", 1);
  ctx.strokeStyle = "#111"; ctx.lineWidth = 1.4; ctx.lineJoin = "round";
  for (let r = 0; r < righe; r++) {
    const da = Math.floor(r * secRiga * fs), a = Math.floor((r + 1) * secRiga * fs), base = hRiga * r + hRiga * 0.6;
    ctx.beginPath();
    for (let k = da; k < a; k++) {
      const xx = ((k - da) / fs) * 25 * pxmm, yy = Math.max(hRiga * r + 2, Math.min(hRiga * (r + 1) - 2, base - mv[k] * 10 * pxmm));
      k === da ? ctx.moveTo(xx, yy) : ctx.lineTo(xx, yy);
    }
    ctx.stroke();
  }
  ctx.fillStyle = "#6b2a2a"; ctx.font = "11px system-ui, sans-serif";
  ctx.fillText("II · 25 mm/s · 10 mm/mV · quadretto grande 0,20 s / 0,5 mV · 10 s in due righe", 4, h - 5);
}

// =====================================================================
// Eventi
// =====================================================================
document.addEventListener("click", async (ev) => {
  if (!ev.target.closest("#scheda-allenamento-contenuto")) return;
  const t = ev.target;
  try {
    const ini = t.closest("[data-al-inizia]");
    if (ini) { await inizia(ini.dataset.alInizia); return; }
    const liv = t.closest("[data-al-livello]");
    if (liv && !liv.disabled) { const [a, l] = liv.dataset.alLivello.split(":"); await inizia("livello", a, Number(l)); return; }
    const rip = t.closest("[data-al-riprendi]");
    if (rip) { await riprendi(Number(rip.dataset.alRiprendi)); return; }
    const sc = t.closest("button[data-al-scelta]");
    if (sc && !sc.disabled) { await rispondi(Number(sc.dataset.alScelta), sc); return; }
    const vi = t.closest("[data-al-vista]");
    if (vi) {
      vistaTracciato = vi.dataset.alVista;
      const v = esito?._voce || partita?.voce;
      const box = t.closest(".al-voce");
      if (v && box) {
        box.querySelectorAll("[data-al-vista]").forEach((b) => b.classList.toggle("attiva", b === vi));
        const mon = box.querySelector(".al-monitor");
        mon.className = `al-monitor ${vistaTracciato}`;
        mon.innerHTML = `<canvas id="al-canvas"></canvas>${vistaTracciato === "monitor" ? `<div class="al-fc"><small>FC</small><b>${v.fc ? esc(v.fc) : "---"}</b></div><small class="al-deriv">II · 25 mm/s · 10 mm/mV</small>` : ""}`;
        fermaMonitor(); avviaTracciato(v).catch(errore);
      }
      return;
    }
    if (t.closest("#al-avanti")) { await avanti(); return; }
    if (t.closest("#al-risultato")) { esito = null; disegnaGioco(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (t.closest("#al-interrompi") || t.closest("#al-torna")) { await mostraHome(); window.scrollTo({ top: 0 }); return; }
    const sg = t.closest("[data-al-scegli]");
    if (sg) {
      stato.scelte = await motore.scegli(sg.dataset.alScegli, sg.dataset.valore);
      applicaPremi();
      const y = window.scrollY; await mostraHome(); window.scrollTo({ top: y });
      return;
    }
    const ap = t.closest("#al-btn-apertura");
    if (ap) {
      if (ap.dataset.conferma !== "1") { ap.dataset.conferma = "1"; ap.textContent = "Tocca di nuovo per confermare"; return; }
      await motore.apriATutti(ap.dataset.si === "1"); await mostraHome();
    }
  } catch (x) { errore(x); }
});

let ridimensiona = null;
window.addEventListener("resize", () => {
  clearTimeout(ridimensiona);
  ridimensiona = setTimeout(() => {
    const v = esito?._voce || partita?.voce;
    if (v?.tipo === "ritmo" && $("#al-canvas") && !$("#al-gioco").hidden) { fermaMonitor(); avviaTracciato(v).catch(() => {}); }
  }, 200);
});
