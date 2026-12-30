// Pagina "Informazioni": autore, versione, fonti, segnalazioni, novità.
//
// La versione si legge da sw.js (costante VERSIONE, che si alza in ogni PR):
// cosi' il numero mostrato e' sempre quello davvero pubblicato, senza doppioni da tenere allineati.
// La data dell'ultimo aggiornamento viene dall'intestazione Last-Modified di GitHub Pages
// (cambia a ogni pubblicazione); se manca si usa la data della prima voce di NOVITA.
//
// NOVITA: quando una PR aggiunge qualcosa che gli utenti notano, aggiungere una riga in cima.

export const AUTORE = { nome: "Lodovico Rossetti", ruolo: "Coordinatore Infermieristico" };

const NOVITA = [
  { data: "2026-12-22", testo: "Riquadro Allenamento in Home, subito dopo Casi clinici." },
  { data: "2026-12-21", testo: "Casi clinici aperti a tutti, con un riquadro in Home tra Quiz del giorno e Cambi turno." },
  { data: "2026-12-19", testo: "Home riordinata: in alto Quiz del giorno e Cambi turno, poi Biblioteca, Corsi e convegni, Portfolio, Reparto e Segnalazioni." },
  { data: "2026-12-19", testo: "Corsi e convegni: ognuno può segnalare ai colleghi un evento formativo con PDF o link. Si vede solo la tua icona e la voce sparisce da sola dopo l'evento." },
  { data: "2026-12-18", testo: "Biblioteca a sezioni: si apre solo la categoria che interessa. Nuove linee guida su folgorazione e fulmine." },
  { data: "2026-12-18", testo: "Pagina Informazioni con autore, versione e fonti." },
  { data: "2026-12-17", testo: "Nuovo aspetto dell'app: icone a linea, barra in basso e tema scuro." },
  { data: "2026-12-16", testo: "Quiz del giorno, Cambi turno, Segnalazioni e Home a tema stagionale." },
  { data: "2026-12-16", testo: "Prima pubblicazione: portfolio dei corsi, Panoramica reparto e Biblioteca." },
];

const FONTI = [
  "Linee guida ERC 2025 (European Resuscitation Council), nella traduzione IRC (Italian Resuscitation Council)",
  "Linee guida ERC-ESICM 2025 sul trattamento post-rianimazione dell'adulto",
  "Linee guida AHA 2025 (American Heart Association), Circostanze speciali della rianimazione: folgorazione",
  "Linee guida ESC 2023 per il trattamento delle sindromi coronariche acute (European Society of Cardiology)",
  "ATLS, Advanced Trauma Life Support, 11ª edizione (American College of Surgeons)",
  "ETC, European Trauma Course Manual, v5",
  "Linea guida europea sulla gestione dell'emorragia nel trauma (Rossaint et al., 2023)",
  "Linee guida della Wilderness Medical Society su prevenzione e trattamento delle lesioni da fulmine (Davis et al., aggiornamento 2014)",
  "Tracciati ECG reali: PhysioNet (Goldberger AL et al.), licenza ODC-By 1.0",
];

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (d) => d.toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });

let cache = null;
async function leggiVersione() {
  if (cache) return cache;
  let versione = "", data = null;
  try {
    const r = await fetch("sw.js", { cache: "no-store" });
    const m = (await r.text()).match(/VERSIONE\s*=\s*["'][^"']*?v(\d+)["']/);
    if (m) versione = m[1];
    const lm = r.headers.get("last-modified");
    if (lm && !isNaN(Date.parse(lm))) data = new Date(lm);
  } catch { /* senza rete: si mostra quel che c'e' */ }
  if (!data) data = new Date(NOVITA[0].data + "T12:00:00");
  cache = { versione, data };
  return cache;
}

export async function apriInfo(box) {
  const disegna = (v) => {
    box.innerHTML = `
      <div class="card info-app">
        <div class="info-testa">
          <img src="icone/icona-192.png" alt="" width="56" height="56">
          <div>
            <h2>Portfolio infermieristico</h2>
            <p class="nota">Pronto Soccorso · Formazione e organizzazione</p>
          </div>
        </div>
        <dl class="info-dati">
          <dt>Ideazione e realizzazione</dt>
          <dd><b>${esc(AUTORE.nome)}</b><br>${esc(AUTORE.ruolo)}</dd>
          <dt>Versione</dt>
          <dd>${v ? (v.versione ? `${esc(v.versione)}` : "non disponibile") : "…"}</dd>
          <dt>Ultimo aggiornamento</dt>
          <dd>${v ? esc(fmt(v.data)) : "…"}</dd>
        </dl>
      </div>

      <div class="card">
        <h2>Fonti</h2>
        <p class="nota">I contenuti formativi (quiz, casi clinici, allenamento) si basano su:</p>
        <ul class="info-elenco">${FONTI.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
        <p class="nota">L'app è uno strumento di formazione e ripasso: non sostituisce le linee guida originali, i protocolli aziendali né i corsi certificati.</p>
      </div>

      <div class="card no-ospite">
        <h2>Segnalazioni e proposte</h2>
        <p>Hai trovato un errore o hai un'idea per migliorare l'app? Scrivi dalla sezione <b>Segnalazioni</b>
        oppure parlane direttamente con il Coordinatore infermieristico.</p>
      </div>

      <div class="card no-ospite">
        <h2>Novità</h2>
        <ul class="info-novita">${NOVITA.map((n) => `<li><span class="nota">${esc(fmt(new Date(n.data + "T12:00:00")))}</span>${esc(n.testo)}</li>`).join("")}</ul>
      </div>

      <p class="info-copy">${esc(AUTORE.nome)}</p>`;
  };
  disegna(null);
  disegna(await leggiVersione());
}
