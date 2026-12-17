// Segnalazioni e proposte: ogni utente scrive al coordinatore, il coordinatore risponde.
// Ognuno vede solo le proprie conversazioni (controllo nelle funzioni seg_* del database).
// In modalita' demo le conversazioni restano nel browser.
import { svgAvatar } from "./avatars.js";
import { icona } from "./pro.js";

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mostra = (el, si) => { el.hidden = !si; };
const quando = (iso) => {
  const d = new Date(iso);
  const oggi = new Date().toDateString() === d.toDateString();
  return oggi ? `oggi ${d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`
    : d.toLocaleString("it-IT", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
};
const TIPI = { get segnalazione() { return `${icona("attenzione", "⚠️", 15)} Segnalazione`; }, get proposta() { return `${icona("idea", "💡", 15)} Proposta`; } };
const STATI = { aperta: "Nuova", in_corso: "In lavorazione", chiusa: "Chiusa" };
const CLASSE_STATO = { aperta: "stato-in-scadenza", in_corso: "ct-accordato", chiusa: "stato-nessuna" };

let motore = null, profilo = null, aperta = null, filtro = "attive", timer = null, avvisa = null;

// ---------------------------------------------------------------------
// Motore: Supabase (funzioni rpc) oppure demo nel browser
// ---------------------------------------------------------------------
function motoreSupabase(rpc) {
  return {
    stato: () => rpc("seg_stato"),
    elenco: () => rpc("seg_elenco"),
    conversazione: (id) => rpc("seg_conversazione", { p_id: id }),
    nuova: (tipo, oggetto, testo) => rpc("seg_nuova", { p_tipo: tipo, p_oggetto: oggetto, p_testo: testo }),
    scrivi: (id, testo) => rpc("seg_scrivi", { p_id: id, p_testo: testo }),
    impostaStato: (id, stato) => rpc("seg_imposta_stato", { p_id: id, p_stato: stato }),
    apriATutti: (si) => rpc("seg_apri_a_tutti", { p_si: si }),
  };
}

// Demo: stesse regole del database, dati nel browser (prova con C001 / I001 / R001)
function motoreDemo(io) {
  const CH = "portfolio-demo-segnalazioni-v1";
  const leggi = () => JSON.parse(localStorage.getItem(CH) || '{"aperto_a":["coordinatore"],"conv":[],"msg":[],"seq":1}');
  const salva = (s) => localStorage.setItem(CH, JSON.stringify(s));
  const coord = io.ruolo === "coordinatore";
  const visibile = (s) => coord || s.aperto_a.includes(io.ruolo);
  const mie = (s) => s.conv.filter((c) => c.utente.id === io.id || coord);
  const nonLetti = (s, c) => s.msg.filter((m) => m.conv === c.id && !m.letto &&
    (c.utente.id === io.id ? m.dal_coordinamento : coord && !m.dal_coordinamento)).length;
  const controlla = (s) => { if (!visibile(s)) throw new Error("Sezione non disponibile"); };
  const persona = (u) => ({ codice: u.codice, cognome: u.cognome, nome: u.nome, avatar: u.avatar, ruolo: u.ruolo });
  return {
    async stato() {
      const s = leggi();
      return { visibile: visibile(s), coordinatore: coord, aperto_a: s.aperto_a,
        non_letti: visibile(s) ? mie(s).reduce((t, c) => t + nonLetti(s, c), 0) : 0 };
    },
    async elenco() {
      const s = leggi(); controlla(s);
      return mie(s).sort((a, b) => b.aggiornato.localeCompare(a.aggiornato)).map((c) => {
        const ms = s.msg.filter((m) => m.conv === c.id);
        return { ...c, mia: c.utente.id === io.id, persona: persona(c.utente), ultimo: ms.at(-1)?.testo.slice(0, 140),
          n_messaggi: ms.length, non_letti: nonLetti(s, c) };
      });
    },
    async conversazione(id) {
      const s = leggi(); controlla(s);
      const c = mie(s).find((x) => x.id === id); if (!c) throw new Error("Conversazione non trovata");
      const mia = c.utente.id === io.id;
      s.msg.forEach((m) => { if (m.conv === id && (mia ? m.dal_coordinamento : !m.dal_coordinamento)) m.letto = true; });
      salva(s);
      return { ...c, mia, persona: persona(c.utente),
        messaggi: s.msg.filter((m) => m.conv === id).map((m) => ({ ...m, mio: m.autore_id === io.id })) };
    },
    async nuova(tipo, oggetto, testo) {
      const s = leggi(); controlla(s);
      if (oggetto.trim().length < 3) throw new Error("Scrivi un oggetto di almeno 3 caratteri");
      if (!testo.trim()) throw new Error("Scrivi il messaggio");
      const ora = new Date().toISOString(); const id = s.seq++;
      s.conv.push({ id, tipo, oggetto: oggetto.trim().slice(0, 120), stato: "aperta", creato: ora, aggiornato: ora,
        utente: { id: io.id, codice: io.codice, cognome: io.cognome, nome: io.nome, avatar: io.avatar, ruolo: io.ruolo } });
      s.msg.push({ id: s.seq++, conv: id, autore_id: io.id, autore: `${io.nome} ${io.cognome}`, dal_coordinamento: false,
        testo: testo.trim().slice(0, 2000), letto: false, creato: ora });
      salva(s); return id;
    },
    async scrivi(id, testo) {
      const s = leggi(); controlla(s);
      const c = mie(s).find((x) => x.id === id); if (!c) throw new Error("Conversazione non trovata");
      if (!testo.trim()) throw new Error("Scrivi il messaggio");
      const dalCoord = c.utente.id !== io.id; const ora = new Date().toISOString();
      s.msg.push({ id: s.seq++, conv: id, autore_id: io.id, autore: `${io.nome} ${io.cognome}`, dal_coordinamento: dalCoord,
        testo: testo.trim().slice(0, 2000), letto: false, creato: ora });
      c.aggiornato = ora;
      if (dalCoord && c.stato === "aperta") c.stato = "in_corso";
      if (!dalCoord && c.stato === "chiusa") c.stato = "aperta";
      salva(s);
    },
    async impostaStato(id, stato) {
      if (!coord) throw new Error("Solo il coordinatore");
      const s = leggi(); const c = s.conv.find((x) => x.id === id); if (c) c.stato = stato; salva(s);
    },
    async apriATutti(si) {
      if (!coord) throw new Error("Solo il coordinatore");
      const s = leggi(); s.aperto_a = si ? ["infermiere", "referente", "coordinatore"] : ["coordinatore"]; salva(s);
    },
  };
}

// ---------------------------------------------------------------------
// Interfaccia
// ---------------------------------------------------------------------
// Chiamata al login: dice se mostrare la scheda e quanti messaggi ci sono da leggere
// avvisaCoordinatore(id): manda l'email di avviso al coordinatore (tramite l'Apps Script), facoltativa
export async function statoSegnalazioni({ demo, rpc, profilo: p, avvisaCoordinatore }) {
  profilo = p;
  avvisa = demo ? null : avvisaCoordinatore;
  motore = demo ? motoreDemo(p) : motoreSupabase(rpc);
  try {
    const s = await motore.stato();
    aggiornaBollino(s.non_letti);
    avviaControllo();
    return { visibile: !!s.visibile, nonLetti: s.non_letti || 0 };
  } catch { return { visibile: false, nonLetti: 0 }; }
}

function aggiornaBollino(n) {
  const b = $("#sg-bollino");
  b.textContent = n > 9 ? "9+" : String(n || "");
  mostra(b, n > 0);
}

// Ogni minuto, con l'app in primo piano, controlla se ci sono risposte nuove
function avviaControllo() {
  clearInterval(timer);
  timer = setInterval(async () => {
    if (document.hidden || !motore) return;
    try {
      const s = await motore.stato();
      aggiornaBollino(s.non_letti);
      if (!$("#scheda-segnalazioni-contenuto").hidden && s.non_letti) aperta ? caricaConversazione(aperta, true) : caricaElenco();
    } catch { /* rete assente: si riprova al giro dopo */ }
  }, 60000);
}

export function fermaSegnalazioni() { clearInterval(timer); timer = null; motore = null; aperta = null; }

export function apriSegnalazioni() {
  aperta = null;
  $("#sg-errore").textContent = "";
  mostra($("#sg-conversazione"), false);
  mostra($("#sg-principale"), true);
  caricaElenco().catch(errore);
}

const errore = (e) => { $("#sg-errore").textContent = e.message; };

async function caricaElenco() {
  const s = await motore.stato();
  aggiornaBollino(s.non_letti);
  const coord = s.coordinatore;
  mostra($("#sg-card-nuova"), !coord || $("#sg-card-nuova").dataset.forza === "1");
  mostra($("#sg-mostra-nuova"), coord && $("#sg-card-nuova").hidden);
  const box = $("#sg-apertura");
  mostra(box, coord);
  if (coord) {
    const tutti = (s.aperto_a || []).length > 1;
    box.innerHTML = `<p class="nota">${tutti
      ? "La sezione è <b>aperta a tutti</b>: infermieri e referenti possono scriverti."
      : "Periodo di prova: la sezione la vedi <b>solo tu</b>."}
      <button class="${tutti ? "pericolo" : "secondario"} piccolo" id="sg-btn-apertura" data-si="${tutti ? "0" : "1"}">
      ${tutti ? "Rimetti in prova (solo io)" : "Apri a tutti"}</button></p>`;
  }
  $("#sg-titolo-elenco").textContent = coord ? "Messaggi ricevuti" : "Le mie segnalazioni e proposte";
  $("#sg-filtro").value = filtro;
  const lista = await motore.elenco();
  const vista = lista.filter((c) => filtro === "tutte" || (filtro === "attive" ? c.stato !== "chiusa" : filtro === "da-leggere" ? c.non_letti > 0 : c.stato === "chiusa"));
  const conteggio = { aperta: 0, in_corso: 0, chiusa: 0 };
  lista.forEach((c) => { conteggio[c.stato]++; });
  $("#sg-conteggio").textContent = lista.length ? `${conteggio.aperta} nuove · ${conteggio.in_corso} in lavorazione · ${conteggio.chiusa} chiuse` : "";
  $("#sg-lista").innerHTML = !lista.length
    ? `<p class="vuoto">${coord ? "Nessun messaggio ricevuto." : "Non hai ancora scritto nulla. Usa il modulo qui sopra."}</p>`
    : !vista.length ? `<p class="vuoto">Nessuna conversazione con questo filtro.</p>`
    : vista.map((c) => `<button class="sg-voce ${c.non_letti ? "nuova" : ""}" data-conv="${c.id}">
        <span class="sg-riga1">
          ${coord && !c.mia ? `<span class="persona">${svgAvatar(c.persona.avatar, 24)}<b>${esc(c.persona.cognome)} ${esc(c.persona.nome)}</b></span>` : `<b>${(TIPI[c.tipo] ?? esc(c.tipo))}</b>`}
          <span class="sg-quando">${quando(c.aggiornato)}</span>
        </span>
        <span class="sg-oggetto">${coord && !c.mia ? `${(TIPI[c.tipo] ?? esc(c.tipo))} · ` : ""}${esc(c.oggetto)}</span>
        <span class="sg-anteprima">${esc(c.ultimo)}</span>
        <span class="sg-riga1"><span class="badge ${CLASSE_STATO[c.stato]}">${STATI[c.stato]}</span>
          ${c.non_letti ? `<span class="bollino">${c.non_letti}</span>` : `<span class="nota">${c.n_messaggi} ${c.n_messaggi === 1 ? "messaggio" : "messaggi"}</span>`}</span>
      </button>`).join("");
}

async function caricaConversazione(id, silenzioso) {
  aperta = id;
  const box = $("#sg-conversazione");
  if (!silenzioso) { mostra($("#sg-principale"), false); mostra(box, true); box.innerHTML = `<p class="nota">Caricamento...</p>`; }
  const c = await motore.conversazione(id);
  const coord = profilo.ruolo === "coordinatore" && !c.mia;
  box.innerHTML = `<div class="card">
    <button class="secondario piccolo" id="sg-indietro">← Tutte le conversazioni</button>
    <div class="intestazione sg-testa">
      <div><div class="nota">${(TIPI[c.tipo] ?? esc(c.tipo))} · aperta ${quando(c.creato)}</div><h2>${esc(c.oggetto)}</h2>
        ${coord ? `<span class="persona">${svgAvatar(c.persona.avatar, 26)}${esc(c.persona.cognome)} ${esc(c.persona.nome)} <span class="nota">(${esc(c.persona.codice)})</span></span>` : ""}</div>
      ${coord ? `<label>Stato <select id="sg-stato">${Object.entries(STATI).map(([k, v]) => `<option value="${k}" ${k === c.stato ? "selected" : ""}>${v}</option>`).join("")}</select></label>`
        : `<span class="badge ${CLASSE_STATO[c.stato]}">${STATI[c.stato]}</span>`}
    </div>
    <div class="sg-messaggi">${c.messaggi.map((m) => `<div class="sg-msg ${m.mio ? "mio" : "altro"}">
        <div class="sg-autore">${m.mio ? "Tu" : m.dal_coordinamento ? `${esc(m.autore)} · Coordinatore` : esc(m.autore)} · ${quando(m.creato)}</div>
        <div class="sg-testo">${esc(m.testo)}</div>
        ${m.mio && m.letto ? `<div class="sg-letto">✓ Letto</div>` : ""}</div>`).join("")}</div>
    <form id="sg-form-risposta">
      <label>${coord ? "Rispondi" : "Aggiungi un messaggio"}
        <textarea name="testo" rows="3" maxlength="2000" required placeholder="${coord ? "Scrivi la risposta..." : "Altri dettagli, una precisazione..."}"></textarea></label>
      <div class="azioni"><button type="submit">Invia</button>
        ${!coord && c.stato === "chiusa" ? `<span class="nota">La conversazione è chiusa: scrivendo la riapri.</span>` : ""}</div>
    </form>
  </div>`;
  const ultimi = box.querySelector(".sg-messaggi");
  ultimi.scrollTop = ultimi.scrollHeight;
  aggiornaBollino((await motore.stato()).non_letti);
}

// ---------------------------------------------------------------------
// Eventi
// ---------------------------------------------------------------------
document.addEventListener("click", async (e) => {
  const voce = e.target.closest("#sg-lista [data-conv]");
  if (voce) { caricaConversazione(Number(voce.dataset.conv)).catch(errore); return; }
  if (e.target.closest("#sg-indietro")) { apriSegnalazioni(); return; }
  if (e.target.closest("#sg-mostra-nuova")) {
    $("#sg-card-nuova").dataset.forza = "1"; mostra($("#sg-card-nuova"), true); mostra($("#sg-mostra-nuova"), false); return;
  }
  const ap = e.target.closest("#sg-btn-apertura");
  if (ap) {
    if (ap.dataset.conferma !== "1") { ap.dataset.conferma = "1"; ap.textContent = "Tocca di nuovo per confermare"; return; }
    try { await motore.apriATutti(ap.dataset.si === "1"); await caricaElenco(); } catch (x) { errore(x); }
  }
});

document.addEventListener("change", async (e) => {
  if (e.target.id === "sg-filtro") { filtro = e.target.value; caricaElenco().catch(errore); }
  if (e.target.id === "sg-stato") {
    try { await motore.impostaStato(aperta, e.target.value); await caricaConversazione(aperta, true); } catch (x) { errore(x); }
  }
});

// L'email al coordinatore e' un di piu': se non parte, il messaggio resta comunque salvato nell'app
function avvisaInSilenzio(id) {
  if (avvisa) avvisa(id).catch((x) => console.warn("Avviso email non inviato:", x.message));
}

document.addEventListener("submit", async (e) => {
  if (e.target.id === "sg-form-nuova") {
    e.preventDefault();
    const f = e.target, bottone = f.querySelector("button[type=submit]");
    $("#sg-errore-nuova").textContent = "";
    bottone.disabled = true;
    try {
      const id = await motore.nuova(f.tipo.value, f.oggetto.value, f.testo.value);
      avvisaInSilenzio(Number(id));
      f.reset();
      $("#sg-ok-nuova").textContent = "Inviato. Il coordinatore lo riceve nell'app e ti risponde qui.";
      setTimeout(() => { $("#sg-ok-nuova").textContent = ""; }, 6000);
      await caricaConversazione(Number(id));
    } catch (x) { $("#sg-errore-nuova").textContent = x.message; }
    finally { bottone.disabled = false; }
  }
  if (e.target.id === "sg-form-risposta") {
    e.preventDefault();
    const f = e.target, bottone = f.querySelector("button[type=submit]");
    bottone.disabled = true;
    try {
      await motore.scrivi(aperta, f.testo.value);
      avvisaInSilenzio(aperta); // lo script avvisa solo se la conversazione e' di chi scrive
      await caricaConversazione(aperta, true);
    }
    catch (x) { errore(x); bottone.disabled = false; }
  }
});
