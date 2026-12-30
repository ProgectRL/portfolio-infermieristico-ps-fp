// Corsi e convegni: bacheca dove chiunque puo' segnalare ai colleghi un corso o un convegno.
// Data obbligatoria (la voce si cancella da sola dopo l'evento), PDF (max 5 MB) o link, nota breve.
// Chi inserisce resta anonimo: si vede solo la sua icona. Elimina: chi l'ha inserito o il coordinatore.
// Le regole stanno nel database (supabase/16_convegni.sql, funzioni cv_*); in modalita' demo nel browser.
import { svgAvatar } from "./avatars.js";
import { icona } from "./pro.js";

export const MAX_MB = 5;
const MAX_NOTA = 300;

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const oggiIso = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const giornoIso = (iso, piu) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + piu); return d.toISOString().slice(0, 10); };
const fmt = (iso, anno = true) => new Date(iso + "T12:00:00").toLocaleDateString("it-IT",
  { weekday: "short", day: "numeric", month: "long", ...(anno ? { year: "numeric" } : {}) });
const tra = (iso) => {
  const g = Math.round((new Date(iso + "T12:00:00") - new Date(oggiIso() + "T12:00:00")) / 86400000);
  return g <= 0 ? "in corso" : g === 1 ? "domani" : g < 60 ? `fra ${g} giorni` : `fra ${Math.round(g / 30)} mesi`;
};

let ctx = null, box = null, voci = [];

// ---------------------------------------------------------------------
// Motore: Supabase oppure demo nel browser
// ---------------------------------------------------------------------
function motoreSupabase({ rpc, archivio, io }) {
  const B = "convegni";
  return {
    async elenco() {
      const r = await rpc("cv_elenco");
      // file degli eventi gia' svolti: li toglie dall'archivio chi apre la bacheca
      if (r.da_rimuovere?.length) archivio.rimuovi(B, r.da_rimuovere).catch(() => {});
      return r.voci || [];
    },
    async aggiungi(v, file) {
      let percorso = null;
      if (file) {
        const sicuro = file.name.normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80);
        percorso = `${io.id}/${Date.now()}-${sicuro}`;
        await archivio.carica(B, percorso, file);
      }
      try {
        await rpc("cv_aggiungi", { p_titolo: v.titolo, p_data: v.data, p_data_fine: v.data_fine, p_nota: v.nota,
          p_url: v.url, p_percorso: percorso, p_nome_file: file?.name || null });
      } catch (x) { if (percorso) await archivio.rimuovi(B, [percorso]).catch(() => {}); throw x; }
    },
    async elimina(v) {
      const percorso = await rpc("cv_elimina", { p_id: v.id });
      if (percorso) await archivio.rimuovi(B, [percorso]).catch(() => {});
    },
    apriPdf: (v) => archivio.link(B, v.percorso),
  };
}

function motoreDemo(io) {
  const CH = "portfolio-demo-convegni-v1";
  const leggi = () => JSON.parse(localStorage.getItem(CH) || '{"voci":[],"seq":1}');
  const salva = (s) => localStorage.setItem(CH, JSON.stringify(s));
  const coord = io.ruolo === "coordinatore", ospite = io.ruolo === "ospite";
  return {
    async elenco() {
      const s = leggi(), oggi = oggiIso();
      s.voci = s.voci.filter((v) => (v.data_fine || v.data) >= oggi); salva(s);
      return s.voci.sort((a, b) => a.data.localeCompare(b.data) || a.titolo.localeCompare(b.titolo))
        .map(({ dati, autore_id, ...v }) => ({ ...v, mio: autore_id === io.id, eliminabile: autore_id === io.id || coord, ...(ospite ? { avatar: null } : {}) }));
    },
    async aggiungi(v, file) {
      if (ospite) throw new Error("Operazione non consentita.");
      const s = leggi();
      if (s.voci.filter((x) => x.autore_id === io.id).length >= 20) throw new Error("Hai già 20 eventi in programma: eliminane uno per aggiungerne un altro");
      const voce = { ...v, id: s.seq++, autore_id: io.id, avatar: io.avatar, creato: new Date().toISOString() };
      if (file) {
        if (file.size > 1.5e6) throw new Error("In modalità prova i PDF devono essere sotto 1,5 MB.");
        voce.dati = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(file); });
        voce.percorso = file.name; voce.nome_file = file.name;
      }
      s.voci.push(voce); salva(s);
    },
    async elimina(v) {
      const s = leggi(), x = s.voci.find((y) => y.id === v.id);
      if (!x || !(x.autore_id === io.id || coord)) throw new Error("Voce non trovata o non tua");
      s.voci = s.voci.filter((y) => y.id !== v.id); salva(s);
    },
    async apriPdf(v) {
      const x = leggi().voci.find((y) => y.id === v.id);
      return URL.createObjectURL(await (await fetch(x.dati)).blob());
    },
  };
}

// Chiamata al login: prepara il motore e restituisce quanti eventi sono in programma (per la Home)
export async function statoConvegni(opz) {
  ctx = { ...opz, motore: opz.demo ? motoreDemo(opz.profilo) : motoreSupabase({ rpc: opz.rpc, archivio: opz.archivio, io: opz.profilo }) };
  try { voci = await ctx.motore.elenco(); return { visibile: true, prossimi: voci.length }; }
  catch { return { visibile: false, prossimi: 0 }; }
}

export async function apriConvegni(contenitore) {
  box = contenitore;
  if (!box.dataset.pronto) { disegnaStruttura(); box.dataset.pronto = "1"; }
  await ricarica();
}

async function ricarica() {
  const lista = box.querySelector("#cv-lista");
  try { voci = await ctx.motore.elenco(); }
  catch (x) { lista.innerHTML = `<p class="errore">${esc(x.message)}</p>`; return; }
  disegnaLista();
}

function disegnaStruttura() {
  const oggi = oggiIso(), max = giornoIso(oggi, 730);
  box.innerHTML = `
    <div class="card">
      <div class="cv-testa">
        <div>
          <h2>Corsi e convegni</h2>
          <p class="nota">Eventi formativi<span class="no-ospite"> segnalati dai colleghi</span>. Ogni voce sparisce da sola il giorno dopo l'evento.</p>
        </div>
        <button type="button" id="cv-nuovo" class="no-ospite">${icona("nota", "➕", 16)} Segnala un evento</button>
      </div>
      <form id="cv-form" class="griglia cv-form" hidden>
        <label class="intera">Titolo
          <input name="titolo" maxlength="150" required placeholder="es. Convegno regionale di emergenza-urgenza">
        </label>
        <label>Data
          <input name="data" type="date" required min="${oggi}" max="${max}">
        </label>
        <label>Fino al <span class="facoltativo">(se dura più giorni)</span>
          <input name="data_fine" type="date" min="${oggi}" max="${max}">
        </label>
        <label class="intera">Programma in PDF <span class="facoltativo">(massimo ${MAX_MB} MB)</span>
          <input name="file" type="file" accept="application/pdf,.pdf">
        </label>
        <label class="intera">Link <span class="facoltativo">(pagina dell'evento o delle iscrizioni)</span>
          <input name="url" type="url" maxlength="500" placeholder="https://...">
        </label>
        <p class="nota intera">Serve almeno uno dei due: il PDF o il link.</p>
        <label class="intera">Nota breve <span class="facoltativo">(facoltativa: luogo, crediti ECM, costo...)</span>
          <textarea name="nota" maxlength="${MAX_NOTA}" rows="2"></textarea>
          <small class="nota" id="cv-conta">0/${MAX_NOTA}</small>
        </label>
        <p class="nota intera">Ai colleghi comparirà solo la tua icona, non il tuo nome. Potrai eliminare l'evento quando vuoi.</p>
        <div class="azioni intera">
          <button type="submit" id="cv-salva">Pubblica</button>
          <button type="button" class="secondario" id="cv-annulla">Annulla</button>
          <span class="errore" id="cv-errore"></span>
        </div>
      </form>
      <div id="cv-lista"><p class="nota">Caricamento...</p></div>
    </div>`;

  const f = box.querySelector("#cv-form");
  const apriForm = (si) => { f.hidden = !si; box.querySelector("#cv-nuovo").hidden = si; if (si) f.titolo.focus(); };
  box.querySelector("#cv-nuovo").addEventListener("click", () => apriForm(true));
  box.querySelector("#cv-annulla").addEventListener("click", () => { f.reset(); box.querySelector("#cv-errore").textContent = ""; apriForm(false); });
  f.nota.addEventListener("input", () => { box.querySelector("#cv-conta").textContent = `${f.nota.value.length}/${MAX_NOTA}`; });
  f.data.addEventListener("change", () => { f.data_fine.min = f.data.value || oggi; });
  f.file.addEventListener("change", () => {
    const file = f.file.files[0], err = box.querySelector("#cv-errore");
    err.textContent = "";
    if (file && file.size > MAX_MB * 1024 * 1024) { err.textContent = `Il PDF pesa ${(file.size / 1048576).toFixed(1)} MB: il massimo è ${MAX_MB} MB.`; f.file.value = ""; }
    else if (file && !/\.pdf$/i.test(file.name) && file.type !== "application/pdf") { err.textContent = "Si possono caricare solo file PDF."; f.file.value = ""; }
  });

  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = box.querySelector("#cv-errore"); err.textContent = "";
    const file = f.file.files[0] || null;
    const v = { titolo: f.titolo.value.trim(), data: f.data.value, data_fine: f.data_fine.value || null,
                nota: f.nota.value.trim() || null, url: f.url.value.trim() || null };
    if (v.titolo.length < 3) { err.textContent = "Scrivi un titolo di almeno 3 caratteri."; return; }
    if (!v.data) { err.textContent = "La data è obbligatoria."; return; }
    if ((v.data_fine || v.data) < oggiIso()) { err.textContent = "La data è già passata."; return; }
    if (v.data_fine && v.data_fine < v.data) { err.textContent = "La data di fine è prima di quella di inizio."; return; }
    if (v.data_fine === v.data) v.data_fine = null;
    if (!file && !v.url) { err.textContent = "Allega il PDF oppure inserisci il link."; return; }
    if (v.url && !/^https?:\/\//i.test(v.url)) { err.textContent = "Il link deve iniziare con https://"; return; }
    if (file && file.size > MAX_MB * 1024 * 1024) { err.textContent = `Il PDF supera i ${MAX_MB} MB.`; return; }
    const btn = box.querySelector("#cv-salva"); btn.disabled = true; btn.textContent = file ? "Caricamento..." : "Pubblicazione...";
    try {
      await ctx.motore.aggiungi(v, file);
      f.reset(); box.querySelector("#cv-conta").textContent = `0/${MAX_NOTA}`; apriForm(false);
      await ricarica();
    } catch (x) { err.textContent = /maximum allowed size|exceeded/i.test(x.message) ? `Il PDF supera i ${MAX_MB} MB.` : x.message; }
    finally { btn.disabled = false; btn.textContent = "Pubblica"; }
  });

  box.querySelector("#cv-lista").addEventListener("click", async (e) => {
    const pdf = e.target.closest("[data-cv-pdf]"), link = e.target.closest("[data-cv-link]"), eli = e.target.closest("[data-cv-elimina]");
    const errore = (m) => { const p = box.querySelector("#cv-errore-lista"); if (p) p.textContent = m; };
    if (link) {
      const v = voci.find((x) => x.id === Number(link.dataset.cvLink));
      if (/^https?:\/\//i.test(v.url)) window.open(v.url, "_blank", "noopener");
    }
    if (pdf) {
      const v = voci.find((x) => x.id === Number(pdf.dataset.cvPdf));
      const w = window.open("", "_blank"); // subito: i telefoni bloccano le finestre aperte dopo un'attesa
      try { const url = await ctx.motore.apriPdf(v); if (w) w.location.href = url; else window.open(url, "_blank", "noopener"); }
      catch (x) { if (w) w.close(); errore(x.message); }
    }
    if (eli) {
      if (eli.dataset.conferma !== "1") { eli.dataset.conferma = "1"; eli.textContent = "Confermi?"; return; }
      const v = voci.find((x) => x.id === Number(eli.dataset.cvElimina));
      try { await ctx.motore.elimina(v); await ricarica(); } catch (x) { errore(x.message); }
    }
  });
}

function disegnaLista() {
  const lista = box.querySelector("#cv-lista");
  if (!voci.length) {
    lista.innerHTML = `<p class="vuoto">Nessun evento in programma.<span class="no-ospite"> Conosci un corso o un convegno interessante? Segnalalo ai colleghi.</span></p>`;
    return;
  }
  lista.innerHTML = `<p class="errore" id="cv-errore-lista"></p><ul class="cv-voci">${voci.map((v) => {
    const quando = v.data_fine ? `dal ${fmt(v.data)} al ${fmt(v.data_fine)}` : fmt(v.data);
    let host = "";
    try { host = v.url ? new URL(v.url).hostname.replace(/^www\./, "") : ""; } catch { /* link non valido: nessun nome */ }
    return `<li class="cv-voce">
      <div class="cv-data"><span class="cv-giorno">${new Date(v.data + "T12:00:00").getDate()}</span>
        <span class="cv-mese">${new Date(v.data + "T12:00:00").toLocaleDateString("it-IT", { month: "short" })}</span>
        <span class="cv-anno">${v.data.slice(0, 4)}</span></div>
      <div class="cv-testo">
        <strong>${esc(v.titolo)}</strong>
        <div class="nota">${esc(quando)} · <b>${tra(v.data)}</b></div>
        ${v.nota ? `<div class="cv-nota">${esc(v.nota)}</div>` : ""}
        <div class="cv-azioni">
          ${v.percorso ? `<button class="piccolo" data-cv-pdf="${v.id}">${icona("pdf", "📄", 15)} PDF</button>` : ""}
          ${v.url && /^https?:\/\//i.test(v.url) ? `<button class="piccolo secondario" data-cv-link="${v.id}">${icona("link", "🔗", 15)} ${esc(host || "Link")}</button>` : ""}
          ${v.eliminabile ? `<button class="piccolo pericolo" data-cv-elimina="${v.id}">Elimina</button>` : ""}
        </div>
      </div>
      ${v.avatar ? `<div class="cv-chi" title="${v.mio ? "Inserito da te" : "Inserito da un collega"}">${svgAvatar(v.avatar, 32)}${v.mio ? '<small class="nota">tu</small>' : ""}</div>` : ""}
    </li>`;
  }).join("")}</ul>`;
}
