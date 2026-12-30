// Scheda "Personale": solo per il coordinatore.
// Crea le persone (account del portfolio + riga nel foglio Utenti del cambiturno),
// reimposta la password provvisoria, disattiva chi lascia il reparto, corregge l'email.
// I controlli veri sono lato server (funzioni gp_* in Supabase e Portfolio.gs):
// qui c'e' solo l'interfaccia.
import { svgAvatar } from "./avatars.js";
import { motoreCambiTurno } from "./cambiturno.js";

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mostra = (el, si) => { el.hidden = !si; };
const ETICHETTE = { infermiere: "Infermiere", referente: "Referente", coordinatore: "Coordinatore", ospite: "Ospite" };
const eOspite = (p) => p.ruolo === "ospite";

let ctx = null, profili = [], foglio = null, erroreFoglio = "", inModificaEmail = null, eventiCollegati = false;

export function passwordProvvisoria() {
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  return String(100000 + (n[0] % 900000));
}

const usaFoglio = () => ctx.demo || !!ctx.cfg.CAMBI_TURNO_URL;
const motore = () => motoreCambiTurno({ demo: ctx.demo, url: ctx.cfg.CAMBI_TURNO_URL, token: ctx.token, profilo: ctx.io });

export async function apriPersonale(c) {
  ctx = c;
  if (!eventiCollegati) { collegaEventi(); eventiCollegati = true; }
  await carica();
  preparaForm();
}

async function carica() {
  $("#gp-errore-lista").textContent = "";
  try { profili = await ctx.api.tuttiProfili(); }
  catch (x) { $("#gp-errore-lista").textContent = x.message; profili = []; }
  foglio = null; erroreFoglio = "";
  if (usaFoglio()) {
    try { foglio = Object.fromEntries((await motore().chiama("personale")).map((r) => [String(r.codice), r])); }
    catch (x) { erroreFoglio = x.message; }
  }
  disegna();
}

function preparaForm() {
  const f = $("#gp-form");
  // Codice proposto: OSP1, OSP2... per gli ospiti, il numero successivo per il personale
  const osp = f.ruolo.value === "ospite";
  mostra($("#gp-nota-ospite"), osp);
  if (!f.codice.value || /^OSP/i.test(f.codice.value) !== osp) {
    const numeri = profili.filter((p) => eOspite(p) === osp).map((p) => Number(osp ? p.codice.replace(/^OSP/i, "") : p.codice)).filter((n) => Number.isInteger(n));
    f.codice.value = osp ? `OSP${Math.max(0, ...numeri) + 1}` : numeri.length ? String(Math.max(...numeri) + 1) : "";
  }
  if (!f.password.value) f.password.value = passwordProvvisoria();
}

function statoPersona(p) {
  if (!p.attivo) return `<span class="badge stato-scaduto">Disattivato</span>`;
  if (p.primo_accesso) return `<span class="badge stato-in-scadenza">Primo accesso da fare</span>`;
  return `<span class="badge stato-valido">Attivo</span>`;
}

function cellaEmail(p) {
  if (eOspite(p)) return `<span class="nota">non richiesta</span>`;
  if (!usaFoglio()) return "";
  if (erroreFoglio) return `<span class="nota">?</span>`;
  const r = foglio?.[String(p.codice)];
  if (!r) return `<span class="nota">Non nel foglio cambi turno</span>${p.ruolo !== "coordinatore" ? ` <button class="secondario piccolo" data-aggiungi-foglio="${esc(p.id)}">Aggiungi</button>` : ""}`;
  if (inModificaEmail === p.id) {
    return `<span class="riga-form"><input id="gp-email-input" type="email" value="${esc(r.email)}" placeholder="nome@esempio.it">
      <button class="piccolo" data-salva-email="${esc(p.id)}">Salva</button><button class="secondario piccolo" data-annulla-email>Annulla</button></span>`;
  }
  return `${r.email ? esc(r.email) : `<span class="nota">non ancora inserita</span>`} <button class="secondario piccolo" data-email="${esc(p.id)}">Modifica</button>`;
}

function disegna() {
  const testo = $("#gp-cerca").value.trim().toLowerCase();
  const anche = $("#gp-disattivati").checked;
  const righe = profili
    .filter((p) => anche || p.attivo)
    .filter((p) => !testo || `${p.cognome} ${p.nome} ${p.codice}`.toLowerCase().includes(testo))
    .sort((a, b) => `${a.cognome} ${a.nome}`.localeCompare(`${b.cognome} ${b.nome}`));
  $("#gp-nota-foglio").textContent = erroreFoglio ? `Foglio cambi turno non raggiungibile: ${erroreFoglio}` : "";
  const personale = profili.filter((p) => !eOspite(p)), nOspiti = profili.filter((p) => eOspite(p) && p.attivo).length;
  const nAttivi = personale.filter((p) => p.attivo).length;
  $("#gp-conteggio").textContent = `${nAttivi} attivi${personale.length > nAttivi ? `, ${personale.length - nAttivi} disattivati` : ""}${nOspiti ? `, ${nOspiti} ${nOspiti === 1 ? "ospite" : "ospiti"}` : ""}`;
  $("#gp-lista").innerHTML = !righe.length ? `<p class="vuoto">Nessuna persona trovata.</p>` : `<table class="schede-mobile">
    <thead><tr><th>Persona</th><th>Codice</th><th>Ruolo</th>${usaFoglio() ? "<th>Email cambi turno</th>" : ""}<th>Stato</th><th></th></tr></thead>
    <tbody>${righe.map((p) => {
      const gestibile = p.id !== ctx.io.id && p.ruolo !== "coordinatore";
      return `<tr>
        <td class="titolo-scheda"><span class="persona">${svgAvatar(p.avatar, 22)} ${esc(p.cognome)} ${esc(p.nome)}</span></td>
        <td data-etichetta="Codice">${esc(p.codice)}</td>
        <td data-etichetta="Ruolo">${esc(ETICHETTE[p.ruolo] || p.ruolo)}</td>
        ${usaFoglio() ? `<td data-etichetta="Email">${cellaEmail(p)}</td>` : ""}
        <td data-etichetta="Stato">${statoPersona(p)}</td>
        <td class="azioni-riga">${!gestibile ? "" : p.attivo
          ? `<button class="secondario piccolo" data-password="${esc(p.id)}">Nuova password</button>
             <button class="secondario piccolo" data-attivo="${esc(p.id)}" data-valore="0">Disattiva</button>`
          : `<button class="secondario piccolo" data-attivo="${esc(p.id)}" data-valore="1">Riattiva</button>`}</td>
      </tr>`;
    }).join("")}</tbody></table>`;
}

const linkApp = () => location.origin + location.pathname.replace(/index\.html$/, "");

function messaggioCredenziali(codice, password, ospite) {
  return `Portfolio infermieristico: ${linkApp()}\nCodice: ${codice}\nPassword provvisoria: ${password}\n` +
    (ospite ? `Al primo accesso ti chiederà di scegliere una password tua.`
      : `Al primo accesso ti chiederà di scegliere una password tua e la tua email personale (serve per i cambi turno).`);
}

function mostraEsito(el, html, testoDaCopiare) {
  el.innerHTML = html + (testoDaCopiare ? ` <button class="secondario piccolo" data-copia>Copia il messaggio da inviare</button>` : "");
  el.dataset.copia = testoDaCopiare || "";
  mostra(el, true);
}

async function aggiungiAlFoglio(p) {
  const r = await motore().chiama("aggiungiPersona", { codice: p.codice, cognome: p.cognome, nome: p.nome });
  return r;
}

function collegaEventi() {
  const f = $("#gp-form");
  f.ruolo.addEventListener("change", preparaForm);
  $("#gp-nuova-password").addEventListener("click", () => { f.password.value = passwordProvvisoria(); });
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("#gp-errore"); err.textContent = "";
    const dati = { codice: f.codice.value.trim(), cognome: f.cognome.value.trim(), nome: f.nome.value.trim(),
      ruolo: f.ruolo.value, password: f.password.value.trim() };
    const btn = f.querySelector("[type=submit]"); btn.disabled = true;
    try {
      const p = await ctx.api.creaPersona(dati);
      let notaFoglio = "";
      if (usaFoglio() && !eOspite(p)) {
        try { await aggiungiAlFoglio(p); notaFoglio = "Aggiunto anche al foglio dei cambi turno."; }
        catch (x) { notaFoglio = `<b>Attenzione:</b> non aggiunto al foglio dei cambi turno (${esc(x.message)}). Riprova dall'elenco qui sotto con "Aggiungi".`; }
      }
      mostraEsito($("#gp-esito"),
        `<p><b>Creato:</b> ${esc(p.cognome)} ${esc(p.nome)}, codice <b>${esc(p.codice)}</b>, password provvisoria <b>${esc(dati.password)}</b>.</p>
         <p class="nota">${eOspite(p) ? "Al primo accesso sceglierà solo la sua password: niente email e niente foglio dei cambi turno." : `Al primo accesso sceglierà la sua password e scriverà la sua email. ${notaFoglio}`}</p>`,
        messaggioCredenziali(p.codice, dati.password, eOspite(p)));
      f.reset();
      await carica();
      preparaForm();
    } catch (x) { err.textContent = x.message; }
    finally { btn.disabled = false; }
  });

  ["#gp-cerca", "#gp-disattivati"].forEach((s) => $(s).addEventListener("input", disegna));

  document.querySelector("#scheda-personale-contenuto").addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-copia")) {
      const box = b.closest("[data-copia]");
      try { await navigator.clipboard.writeText(box.dataset.copia); b.textContent = "Copiato"; }
      catch { b.textContent = "Copia non riuscita: seleziona il testo a mano"; }
      return;
    }
    const persona = (id) => profili.find((p) => p.id === id);
    const esito = $("#gp-esito-lista"), err = $("#gp-errore-lista");
    err.textContent = "";

    // Conferma in due tempi sul pulsante (niente finestre di dialogo)
    const conferma = () => { if (b.dataset.conferma === "1") return true; b.dataset.conferma = "1"; b.textContent = "Confermi?"; return false; };

    try {
      if (b.dataset.password) {
        if (!conferma()) return;
        const p = persona(b.dataset.password), pw = passwordProvvisoria();
        await ctx.api.reimpostaPassword(p.id, pw);
        mostraEsito(esito, `<p><b>Nuova password provvisoria</b> per ${esc(p.cognome)} ${esc(p.nome)} (codice ${esc(p.codice)}): <b>${esc(pw)}</b>. Al prossimo accesso dovrà sceglierne una sua.</p>`,
          messaggioCredenziali(p.codice, pw, eOspite(p)));
        await carica();
      } else if (b.dataset.attivo) {
        if (!conferma()) return;
        const p = persona(b.dataset.attivo), si = b.dataset.valore === "1";
        await ctx.api.impostaAttivo(p.id, si);
        let nota = "";
        if (usaFoglio() && !eOspite(p)) {
          try { await motore().chiama("disattiva", { codice: p.codice, si: !si }); }
          catch (x) { nota = ` Il foglio dei cambi turno non è stato aggiornato (${esc(x.message)}).`; }
        }
        mostraEsito(esito, `<p>${esc(p.cognome)} ${esc(p.nome)}: <b>${si ? "riattivato" : "disattivato"}</b>.${si ? "" : eOspite(p) ? " Non può più entrare." : " Non può più entrare e non compare più tra i colleghi dei cambi turno; i suoi corsi restano registrati."}${nota}</p>`);
        await carica();
      } else if (b.dataset.email) {
        inModificaEmail = b.dataset.email; disegna(); $("#gp-email-input")?.focus();
      } else if (b.hasAttribute("data-annulla-email")) {
        inModificaEmail = null; disegna();
      } else if (b.dataset.salvaEmail) {
        const p = persona(b.dataset.salvaEmail), email = $("#gp-email-input").value.trim();
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = "Indirizzo email non valido."; return; }
        await motore().chiama("impostaEmailDi", { codice: p.codice, email });
        inModificaEmail = null;
        mostraEsito(esito, `<p>Email di ${esc(p.cognome)} ${esc(p.nome)} aggiornata.</p>`);
        await carica();
      } else if (b.dataset.aggiungiFoglio) {
        const p = persona(b.dataset.aggiungiFoglio);
        await aggiungiAlFoglio(p);
        mostraEsito(esito, `<p>${esc(p.cognome)} ${esc(p.nome)} aggiunto al foglio dei cambi turno.</p>`);
        await carica();
      }
    } catch (x) { err.textContent = x.message; }
  });
}
