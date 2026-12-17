// Cambi turno dentro il portfolio.
// L'interfaccia e' qui; il "motore" resta l'Apps Script del cambiturno (foglio Google,
// email con i link Accorda/Rifiuta, promemoria e scadenze automatiche).
// Ogni chiamata porta il lasciapassare del login del portfolio, che l'Apps Script verifica.
import { icona } from "./pro.js";

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mostra = (el, si) => { el.hidden = !si; };

// Stati scritti nel foglio dall'Apps Script (non cambiarli: li usa anche la vecchia app)
const STATI = {
  "In attesa": { etichetta: "In attesa del collega", classe: "ct-attesa" },
  "Accordato con collega": { etichetta: "Accordato, attende il coordinatore", classe: "ct-accordato" },
  "Approvato dal coordinatore": { etichetta: "Approvato", classe: "ct-approvato" },
  "Rifiutato dal collega": { etichetta: "Rifiutato dal collega", classe: "ct-rifiutato" },
  "Rifiutato dal coordinatore": { etichetta: "Rifiutato dal coordinatore", classe: "ct-rifiutato" },
  "Scaduta": { etichetta: "Scaduta (nessuna risposta in 3 giorni)", classe: "ct-scaduta" },
};
const badgeStato = (s) => `<span class="badge ${STATI[s]?.classe || "ct-scaduta"}">${esc(STATI[s]?.etichetta || s)}</span>`;
const CONCLUSI = ["Approvato dal coordinatore", "Rifiutato dal collega", "Rifiutato dal coordinatore", "Scaduta"];

// "2026-04-17" o "17/04/2026" -> "17/04/2026"; ISO completo -> data e ora
function fmt(v) {
  if (!v) return "";
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const d = new Date(s);
    return d.toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.split("-").reverse().join("/");
  return s;
}
// Chiave "AAAA-MM" dalla data del cambio (per filtri per mese)
function meseDi(r) {
  const s = String(r.dataCambio || "");
  let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2]}`;
  m = s.match(/^(\d{4})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}` : "";
}
const NOMI_MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const nomeMese = (k) => { const [a, m] = k.split("-"); return `${NOMI_MESI[Number(m) - 1]} ${a}`; };
// Le date del cambio sono "AAAA-MM-GG" oppure "GG/MM/AAAA": chiave ordinabile
// Regola della vecchia app: la data minima del cambio e' il martedi' successivo al prossimo
// mercoledi' (se oggi e' mercoledi', si conta quello della settimana dopo)
export function dataMinimaCambio(oggi = new Date()) {
  const d = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
  let alMercoledi = (3 - d.getDay() + 7) % 7;
  if (alMercoledi === 0) alMercoledi = 7;
  d.setDate(d.getDate() + alMercoledi + 6);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const ordData = (r) => { const s = String(r.dataCambio || ""); const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : s; };

// =====================================================================
// Collegamento al motore (Apps Script) oppure motore finto in modalita' demo
// =====================================================================
// Usato anche dalla scheda Personale e dal primo accesso (stesso motore, stesso lasciapassare)
export function motoreCambiTurno({ demo, url, token, profilo }) {
  if (demo && profilo) { motoreDemo.codice = profilo.codice; motoreDemo.ruolo = profilo.ruolo; }
  return creaMotore({ demo, url, token });
}

function creaMotore({ demo, url, token }) {
  if (demo) return motoreDemo();
  return {
    async chiama(fn, args = {}) {
      if (!url) throw new Error("Manca l'indirizzo dell'Apps Script del cambiturno (CAMBI_TURNO_URL in config.js).");
      const t = await token();
      let r;
      // Corpo come testo semplice: niente richieste preliminari, Apps Script risponde direttamente
      try { r = await fetch(url, { method: "POST", body: JSON.stringify({ token: t, fn, args }) }); }
      catch { throw new Error("Il cambiturno non risponde. Controlla la connessione e riprova."); }
      let j;
      try { j = await r.json(); } catch { throw new Error("Risposta non valida dal cambiturno (deployment da aggiornare?)."); }
      if (!j.ok) throw new Error(j.errore || "Errore del cambiturno.");
      return j.dati;
    },
  };
}

function motoreDemo() {
  const CHIAVE = "portfolio-demo-cambiturno-v1";
  const utenti = [
    { codice: "C001", nome: "BIANCHI MARTA", email: "marta@example.org" },
    { codice: "R001", nome: "VERDI LUCA", email: "luca@example.org" },
    { codice: "I001", nome: "ROSSI GIULIA", email: "giulia@example.org" },
    { codice: "I002", nome: "ESPOSITO MARCO", email: "marco@example.org" },
    { codice: "I003", nome: "ROMANO SARA", email: "" },
  ];
  const oggi = new Date();
  const g = (n) => { const d = new Date(oggi); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const riga = (id, rich, coll, dc, tc, ta, stato, nc = "") => ({
    id, timestamp: new Date(oggi - 86400000 * 2).toISOString(), richiedente: rich.nome, matricola: rich.codice,
    collega: coll.nome, dataCambio: dc, turnoCeduto: tc, turnoAcquisito: ta, note: "", stato,
    dataRisposta: stato === "In attesa" ? "" : fmt(new Date(oggi - 86400000).toISOString()), noteCoordinatore: nc, emailInviata: "SI", reminder: "",
  });
  const [C, R, I1, I2] = utenti;
  const iniziale = () => ({ richieste: [
    riga("CT-1", I1, I2, g(5), "D", "Riposo", "Accordato con collega"),
    riga("CT-2", I2, R, g(9), "V", "D9", "In attesa"),
    riga("CT-3", R, I1, g(-10), "D9", "V", "Approvato dal coordinatore"),
    riga("CT-4", I1, C, g(12), "Riposo", "D", "Rifiutato dal collega"),
    riga("CT-5", C, I2, g(3), "D", "V", "Accordato con collega"),
    riga("CT-6", I2, I1, g(-20), "Ferie", "D", "Scaduta"),
  ], email: {} });
  let db = JSON.parse(localStorage.getItem(CHIAVE) || "null") || iniziale();
  const salva = () => localStorage.setItem(CHIAVE, JSON.stringify(db));
  // Persone aggiunte dalla scheda Personale (in demo restano in questo browser)
  const tutti = () => [...utenti, ...(db.nuovi || [])];
  const chi = () => { const u = tutti().find((x) => x.codice === motoreDemo.codice) || utenti[0]; return { ...u, email: db.email[u.codice] ?? u.email }; };
  const conteggi = () => {
    const s = { totali: 0, inAttesa: 0, accordati: 0, approvati: 0, rifiutatiCollega: 0, rifiutatiCoordinatore: 0, scadute: 0 };
    const k = { "In attesa": "inAttesa", "Accordato con collega": "accordati", "Approvato dal coordinatore": "approvati",
      "Rifiutato dal collega": "rifiutatiCollega", "Rifiutato dal coordinatore": "rifiutatiCoordinatore", Scaduta: "scadute" };
    db.richieste.forEach((r) => { s.totali++; s[k[r.stato]]++; });
    return s;
  };
  const coord = () => { if (motoreDemo.ruolo !== "coordinatore") throw new Error("Funzione riservata al coordinatore."); };
  return {
    async chiama(fn, a = {}) {
      await new Promise((r) => setTimeout(r, 150));
      const io = chi();
      switch (fn) {
        case "io": return { codice: io.codice, nome: io.nome, coordinatore: motoreDemo.ruolo === "coordinatore", haEmail: !!io.email, email: io.email.replace(/^(.).*(.@)/, "$1***$2"), turni: ["D", "D9", "V", "Riposo", "Ferie"] };
        case "impostaEmail": db.email[io.codice] = a.email; salva(); return { haEmail: true, email: a.email };
        case "colleghi": return tutti().filter((u) => u.codice !== io.codice && !(db.disattivati || []).includes(u.codice)).map((u) => ({ codice: u.codice, nome: u.nome, haEmail: !!(db.email[u.codice] ?? u.email) }));
        case "mie": return { inviate: db.richieste.filter((r) => r.matricola === io.codice), ricevute: db.richieste.filter((r) => r.collega === io.nome) };
        case "invia": {
          const col = tutti().find((u) => u.codice === a.collegaCodice);
          if (!(db.email[col.codice] ?? col.email)) throw new Error(`${col.nome} non si è ancora registrato/a nell'app. Chiedigli di effettuare il primo accesso.`);
          db.richieste.push({ ...riga("CT-" + Date.now(), io, col, a.dataCambio, a.turnoCeduto, a.turnoAcquisito, "In attesa"), note: a.note || "", timestamp: new Date().toISOString() });
          salva(); return { status: "ok", emailSent: true };
        }
        case "tutte": coord(); return JSON.parse(JSON.stringify(db.richieste));
        case "statistiche": coord(); return { conteggi: conteggi(), avanzate: { topOperatori: [{ nome: R.nome, cambi: 1 }, { nome: I1.nome, cambi: 1 }], turniStats: [{ turno: "D9", ceduti: 1, acquisiti: 0 }, { turno: "V", ceduti: 0, acquisiti: 1 }], mesiStats: [] }, quotaEmail: 100 };
        case "decidi": {
          coord();
          const r = db.richieste.find((x) => x.id === a.id);
          if (a.risposta === "approve" && r.stato !== "Accordato con collega") return { status: "error", message: "Puoi approvare solo richieste accordate con il collega. Stato attuale: " + r.stato };
          r.stato = a.risposta === "approve" ? "Approvato dal coordinatore" : "Rifiutato dal coordinatore";
          r.noteCoordinatore = a.motivazione || ""; r.dataRisposta = fmt(new Date().toISOString()); salva();
          return { status: "ok", newStatus: r.stato };
        }
        case "personale": coord();
          return tutti().map((u) => ({ codice: u.codice, nome: u.nome, email: db.email[u.codice] ?? u.email, disattivato: (db.disattivati || []).includes(u.codice) }));
        case "aggiungiPersona": {
          coord();
          db.disattivati = (db.disattivati || []).filter((c) => c !== a.codice);
          const c = tutti().find((u) => u.codice === a.codice);
          if (c) { salva(); return { giaPresente: true, nome: c.nome }; }
          const nome = `${a.cognome} ${a.nome}`.trim().toUpperCase();
          (db.nuovi ||= []).push({ codice: a.codice, nome, email: "" }); salva();
          return { giaPresente: false, nome };
        }
        case "impostaEmailDi": coord(); db.email[a.codice] = a.email || ""; salva(); return { email: a.email };
        case "disattiva": coord();
          db.disattivati = (db.disattivati || []).filter((c) => c !== a.codice);
          if (a.si !== false) db.disattivati.push(a.codice);
          salva(); return { ok: true };
        case "reinvia": coord(); return { status: "ok", message: "Reinvio completato: 0 inviate" };
        case "csv": coord(); return "ID,Richiedente,Collega,Data Cambio,Stato\n" + db.richieste.map((r) => [r.id, r.richiedente, r.collega, r.dataCambio, r.stato].join(",")).join("\n");
        default: throw new Error("Funzione non disponibile: " + fn);
      }
    },
  };
}

// =====================================================================
// Interfaccia
// =====================================================================
let motore, io, mie = { inviate: [], ricevute: [] }, tutte = [], filtroGestione = "da-approvare", sotto = "nuova";

export function visibileA(ruolo, cfg) {
  return (cfg.CAMBI_TURNO_VISIBILE_A || ["coordinatore"]).includes(ruolo);
}

export async function apriCambiTurno({ demo, url, token, profilo }) {
  if (!motore) {
    motore = creaMotore({ demo, url, token });
    if (demo) { motoreDemo.codice = profilo.codice; motoreDemo.ruolo = profilo.ruolo; }
    collegaEventi();
  }
  if (demo) { motoreDemo.codice = profilo.codice; motoreDemo.ruolo = profilo.ruolo; }
  $("#ct-errore-generale").textContent = "";
  try {
    io = await motore.chiama("io");
  } catch (x) { $("#ct-errore-generale").textContent = x.message; mostra($("#ct-corpo"), false); return; }
  mostra($("#ct-corpo"), true);
  mostra($("#ct-sotto-gestione"), io.coordinatore);
  mostra($("#ct-card-email"), !io.haEmail);
  $("#ct-chi").textContent = `${io.nome} · cod. ${io.codice}`;
  const opz = `<option value="">Seleziona...</option>` + io.turni.map((t) => `<option>${esc(t)}</option>`).join("");
  $("#ct-form [name=turnoCeduto]").innerHTML = opz;
  $("#ct-form [name=turnoAcquisito]").innerHTML = opz;
  impostaDataMinima();
  cambiaSotto(io.coordinatore && sotto === "nuova" ? "gestione" : sotto);
  caricaColleghi();
}

export function chiudiCambiTurno() { motore = null; io = null; tutte = []; mie = { inviate: [], ricevute: [] }; sotto = "nuova"; }

function impostaDataMinima() {
  const campo = $("#ct-form [name=dataCambio]"), min = dataMinimaCambio();
  campo.min = min;
  if (!campo.value || campo.value < min) campo.value = min;
  $("#ct-nota-data").textContent = `Si può chiedere un cambio dal ${fmt(min)} in poi.`;
}

function cambiaSotto(n) {
  sotto = n;
  document.querySelectorAll("#ct-sottoschede button").forEach((b) => b.classList.toggle("attiva", b.dataset.ct === n));
  ["nuova", "inviate", "ricevute", "storico", "gestione"].forEach((k) => mostra($(`#ct-${k}`), k === n));
  if (["inviate", "ricevute", "storico"].includes(n)) caricaMie();
  if (n === "gestione") caricaGestione();
}

async function caricaColleghi() {
  try {
    const lista = await motore.chiama("colleghi");
    $("#ct-form [name=collegaCodice]").innerHTML = `<option value="">Seleziona il collega...</option>` +
      lista.map((c) => `<option value="${esc(c.codice)}" ${c.haEmail ? "" : "disabled"}>${esc(c.nome)}${c.haEmail ? "" : " (non ha ancora attivato l'app)"}</option>`).join("");
  } catch (x) { $("#ct-errore-form").textContent = x.message; }
}

// ----- Schede della persona -----
function schedaRichiesta(r, { vista }) {
  const altro = vista === "ricevuta" ? `da <b>${esc(r.richiedente)}</b>` : vista === "inviata" ? `a <b>${esc(r.collega)}</b>` : `<b>${esc(r.richiedente)}</b> → <b>${esc(r.collega)}</b>`;
  return `<div class="ct-richiesta">
    <div class="ct-riga1"><span class="ct-data">${icona("calendario", "📅", 16)} ${esc(fmt(r.dataCambio))}</span>${badgeStato(r.stato)}</div>
    <div>${altro}</div>
    <div class="ct-turni"><span class="ct-cede">${esc(r.turnoCeduto)}</span> → <span class="ct-acquisisce">${esc(r.turnoAcquisito)}</span>
      <small class="nota">(${vista === "ricevuta" ? "il collega cede / acquisisce" : "ceduto / acquisito"})</small></div>
    ${r.note ? `<div class="nota">${icona("nota", "📝", 15)} ${esc(r.note)}</div>` : ""}
    ${r.noteCoordinatore ? `<div class="nota">${icona("bilancia", "⚖️", 15)} Nota del coordinatore: ${esc(r.noteCoordinatore)}</div>` : ""}
    <div class="nota ct-cronologia">Inviata ${esc(fmt(r.timestamp))}${r.dataRisposta ? ` · ultimo aggiornamento ${esc(fmt(r.dataRisposta))}` : ""}${r.emailInviata === "NO" ? " · <b>email al collega non partita</b>" : ""}</div>
    ${vista === "gestione" && r.stato === "Accordato con collega" ? `<div class="ct-decisione">
        <input class="ct-motivazione" maxlength="300" placeholder="Nota per i due colleghi (facoltativa)">
        <div class="azioni"><button class="piccolo" data-decidi="approve" data-id="${esc(r.id)}">✓ Approva</button>
        <button class="piccolo pericolo" data-decidi="reject" data-id="${esc(r.id)}">✗ Rifiuta</button></div></div>` : ""}
    ${vista === "gestione" && r.stato === "In attesa" ? `<div class="ct-decisione"><button class="piccolo secondario" data-decidi="reject" data-id="${esc(r.id)}">✗ Rifiuta comunque</button></div>` : ""}
  </div>`;
}

const ordina = (l) => [...l].sort((a, b) => ordData(b).localeCompare(ordData(a)) || String(b.id).localeCompare(String(a.id)));

async function caricaMie() {
  const err = $("#ct-errore-liste"); err.textContent = "";
  ["#ct-lista-inviate", "#ct-lista-ricevute", "#ct-lista-storico"].forEach((s) => { if (!$(s).innerHTML) $(s).innerHTML = `<p class="nota">Caricamento...</p>`; });
  try { mie = await motore.chiama("mie"); } catch (x) { err.textContent = x.message; return; }
  const aperte = (l) => l.filter((r) => !CONCLUSI.includes(r.stato));
  const vuoto = (t) => `<p class="vuoto">${t}</p>`;
  $("#ct-lista-inviate").innerHTML = aperte(mie.inviate).length ? ordina(aperte(mie.inviate)).map((r) => schedaRichiesta(r, { vista: "inviata" })).join("") : vuoto("Nessuna richiesta in corso.");
  $("#ct-lista-ricevute").innerHTML = aperte(mie.ricevute).length ? ordina(aperte(mie.ricevute)).map((r) => schedaRichiesta(r, { vista: "ricevuta" })).join("") : vuoto("Nessuna richiesta ricevuta in corso.");
  const nInv = aperte(mie.inviate).length, nRic = mie.ricevute.filter((r) => r.stato === "In attesa").length;
  $("#ct-n-inviate").textContent = nInv ? ` (${nInv})` : "";
  $("#ct-n-ricevute").textContent = nRic ? ` (${nRic})` : "";
  disegnaStorico();
}

function disegnaStorico() {
  const tutteMie = [...mie.inviate.map((r) => ({ ...r, _v: "inviata" })), ...mie.ricevute.map((r) => ({ ...r, _v: "ricevuta" }))]
    .filter((r) => CONCLUSI.includes(r.stato));
  const sel = $("#ct-mese-storico"), scelto = sel.value;
  const mesi = [...new Set(tutteMie.map(meseDi).filter(Boolean))].sort().reverse();
  sel.innerHTML = `<option value="">Tutti i mesi</option>` + mesi.map((m) => `<option value="${m}" ${m === scelto ? "selected" : ""}>${nomeMese(m)}</option>`).join("");
  const lista = ordina(tutteMie.filter((r) => !sel.value || meseDi(r) === sel.value));
  $("#ct-lista-storico").innerHTML = lista.length ? lista.map((r) => schedaRichiesta(r, { vista: r._v })).join("") : `<p class="vuoto">Nessuna richiesta conclusa.</p>`;
}

// ----- Gestione (coordinatore) -----
const FILTRI = [
  ["da-approvare", "Da approvare", (r) => r.stato === "Accordato con collega"],
  ["attesa", "In attesa del collega", (r) => r.stato === "In attesa"],
  ["approvati", "Approvati", (r) => r.stato === "Approvato dal coordinatore"],
  ["rifiutati", "Rifiutati", (r) => r.stato === "Rifiutato dal collega" || r.stato === "Rifiutato dal coordinatore"],
  ["scadute", "Scadute", (r) => r.stato === "Scaduta"],
  ["tutte", "Tutte", () => true],
];

async function caricaGestione() {
  const err = $("#ct-errore-gestione"); err.textContent = "";
  if (!tutte.length) $("#ct-lista-gestione").innerHTML = `<p class="nota">Caricamento...</p>`;
  try {
    const [t, s] = await Promise.all([motore.chiama("tutte"), motore.chiama("statistiche")]);
    tutte = t; disegnaStatistiche(s);
  } catch (x) { err.textContent = x.message; return; }
  disegnaGestione();
}

function disegnaGestione() {
  $("#ct-tessere").innerHTML = FILTRI.map(([k, et, f]) => `<button class="tessera ${k === filtroGestione ? "scelta" : ""}" data-filtro="${k}">
    <div class="nome">${et}</div><div class="numero">${tutte.filter(f).length}</div></button>`).join("");
  const n = tutte.filter(FILTRI[0][2]).length;
  const bollino = $("#ct-bollino"); bollino.textContent = n; mostra(bollino, n > 0);
  $("#ct-n-gestione").textContent = n ? ` (${n})` : "";
  const sel = $("#ct-mese-gestione"), scelto = sel.value;
  const mesi = [...new Set(tutte.map(meseDi).filter(Boolean))].sort().reverse();
  sel.innerHTML = `<option value="">Tutti i mesi</option>` + mesi.map((m) => `<option value="${m}" ${m === scelto ? "selected" : ""}>${nomeMese(m)}</option>`).join("");
  const q = $("#ct-cerca").value.trim().toLowerCase();
  const f = FILTRI.find((x) => x[0] === filtroGestione)[2];
  let lista = tutte.filter(f).filter((r) => (!sel.value || meseDi(r) === sel.value) &&
    (!q || [r.richiedente, r.collega, r.matricola, r.note].join(" ").toLowerCase().includes(q)));
  // Da approvare: prima i cambi piu' vicini nel tempo
  lista = filtroGestione === "da-approvare" || filtroGestione === "attesa" ? [...lista].sort((a, b) => ordData(a).localeCompare(ordData(b))) : ordina(lista);
  $("#ct-lista-gestione").innerHTML = lista.length ? lista.map((r) => schedaRichiesta(r, { vista: "gestione" })).join("") : `<p class="vuoto">Nessuna richiesta.</p>`;
}

function disegnaStatistiche(s) {
  const a = s.avanzate || {};
  $("#ct-quota").textContent = `Email ancora disponibili oggi: ${s.quotaEmail}`;
  const tab = (titolo, righe) => righe.length ? `<h3>${titolo}</h3><table class="ct-stat">${righe.join("")}</table>` : "";
  $("#ct-statistiche").innerHTML =
    tab("Chi cambia di più (cambi approvati)", (a.topOperatori || []).map((o) => `<tr><td>${esc(o.nome)}</td><td>${o.cambi}</td></tr>`)) +
    tab("Turni ceduti / acquisiti (approvati)", (a.turniStats || []).map((t) => `<tr><td>${esc(t.turno)}</td><td>${t.ceduti} ceduti</td><td>${t.acquisiti} acquisiti</td></tr>`)) +
    tab("Richieste per mese del cambio", (a.mesiStats || []).map((m) => `<tr><td>${esc(m.mese)}</td><td>${m.totale}</td></tr>`)) ||
    `<p class="vuoto">Ancora nessun dato.</p>`;
}

// ----- Eventi -----
function collegaEventi() {
  if (collegaEventi.fatto) return; collegaEventi.fatto = true;
  document.querySelectorAll("#ct-sottoschede button").forEach((b) => b.addEventListener("click", () => cambiaSotto(b.dataset.ct)));
  $("#ct-mese-storico").addEventListener("change", disegnaStorico);
  $("#ct-mese-gestione").addEventListener("change", disegnaGestione);
  $("#ct-cerca").addEventListener("input", disegnaGestione);
  $("#ct-tessere").addEventListener("click", (e) => {
    const t = e.target.closest("[data-filtro]"); if (!t) return;
    filtroGestione = t.dataset.filtro; disegnaGestione();
  });

  $("#ct-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, err = $("#ct-errore-form"), ok = $("#ct-ok-form");
    err.textContent = ""; ok.textContent = "";
    if (f.dataCambio.value < dataMinimaCambio()) { err.textContent = `Data non valida: scegli dal ${fmt(dataMinimaCambio())} in poi.`; return; }
    if (f.turnoCeduto.value === f.turnoAcquisito.value) { err.textContent = "Il turno ceduto e quello acquisito sono uguali."; return; }
    const btn = f.querySelector("button[type=submit]"); btn.disabled = true; btn.textContent = "Invio...";
    try {
      const r = await motore.chiama("invia", { collegaCodice: f.collegaCodice.value, dataCambio: f.dataCambio.value,
        turnoCeduto: f.turnoCeduto.value, turnoAcquisito: f.turnoAcquisito.value, note: f.note.value.trim() });
      if (r.status !== "ok") throw new Error(r.message || "Richiesta non inviata.");
      const nome = f.collegaCodice.selectedOptions[0].textContent;
      f.reset(); impostaDataMinima();
      ok.textContent = r.emailSent ? `Richiesta inviata. ${nome} riceverà un'email per accordare o rifiutare.`
        : "Richiesta registrata, ma l'email al collega non è partita (limite giornaliero). Il coordinatore può reinviarla.";
    } catch (x) { err.textContent = x.message; }
    finally { btn.disabled = false; btn.textContent = "Invia richiesta"; }
  });

  $("#ct-form-email").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("#ct-errore-email"); err.textContent = "";
    try { await motore.chiama("impostaEmail", { email: e.target.email.value.trim() }); io.haEmail = true; mostra($("#ct-card-email"), false); }
    catch (x) { err.textContent = x.message; }
  });

  $("#ct-lista-gestione").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-decidi]"); if (!b) return;
    const approva = b.dataset.decidi === "approve";
    if (b.dataset.conferma !== "1") { b.dataset.conferma = "1"; b.textContent = approva ? "Confermi l'approvazione?" : "Confermi il rifiuto?"; return; }
    const scheda = b.closest(".ct-richiesta");
    const motivazione = scheda.querySelector(".ct-motivazione")?.value.trim() || "";
    scheda.querySelectorAll("button").forEach((x) => { x.disabled = true; });
    try {
      const r = await motore.chiama("decidi", { id: b.dataset.id, risposta: b.dataset.decidi, motivazione });
      if (r.status !== "ok") throw new Error(r.message);
      await caricaGestione();
    } catch (x) { $("#ct-errore-gestione").textContent = x.message; scheda.querySelectorAll("button").forEach((y) => { y.disabled = false; }); }
  });

  $("#ct-btn-csv").addEventListener("click", async () => {
    try {
      const csv = await motore.chiama("csv");
      const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: `cambi_turno_${new Date().toISOString().slice(0, 10)}.csv` });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (x) { $("#ct-errore-gestione").textContent = x.message; }
  });

  $("#ct-btn-reinvia").addEventListener("click", async (e) => {
    const b = e.target; b.disabled = true;
    try { const r = await motore.chiama("reinvia"); $("#ct-esito-reinvio").textContent = r.message || ""; await caricaGestione(); }
    catch (x) { $("#ct-errore-gestione").textContent = x.message; }
    finally { b.disabled = false; }
  });
}
