// Portfolio infermieristico - logica dell'app (nessun framework, nessuna build)
import { AVATAR, svgAvatar, nomeAvatar, eEmergenza } from "./avatars.js";
import { apriCambiTurno, chiudiCambiTurno, visibileA, motoreCambiTurno } from "./cambiturno.js";
import { statoQuiz, apriQuiz } from "./quiz.js";
import { apriPersonale } from "./personale.js";
import { disegnaHome, iconaPeriodo, azzeraAnteprima } from "./home.js";
import { preparaStilePro, applicaStilePro, icona, stileProAttivo } from "./pro.js";
import { statoSegnalazioni, apriSegnalazioni, fermaSegnalazioni } from "./segnalazioni.js";
import { statoCasi, apriCasi, casiDaFare } from "./casi.js";
import { statoAllenamento, apriAllenamento, applicaPremi } from "./allenamento.js";
import { apriInfo } from "./info.js";
import { statoConvegni, apriConvegni } from "./convegni.js";
const CFG = window.APP_CONFIG || {};
const DEMO = !CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY;
const PREAVVISO = CFG.GIORNI_PREAVVISO_SCADENZA ?? 90;

// =====================================================================
// Accesso ai dati: due implementazioni con la stessa interfaccia
// =====================================================================

async function creaApiSupabase() {
  // Versione fissata: un aggiornamento esterno della libreria non puo' cambiare l'app da solo.
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm");
  const sb = createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  const ok = ({ data, error }) => { if (error) throw new Error(traduciErrore(error.message)); return data; };
  const email = (m) => `${m.trim().toLowerCase()}@${CFG.DOMINIO_EMAIL || "portfolio.local"}`;

  async function profilo() {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return null;
    return ok(await sb.from("profili").select("*").eq("id", user.id).single());
  }
  return {
    profilo,
    // Lasciapassare del login, usato dal cambiturno per sapere chi chiama
    async token() { return (await sb.auth.getSession()).data.session?.access_token || ""; },
    async accedi(codice, password) {
      ok(await sb.auth.signInWithPassword({ email: email(codice), password }));
      const p = await profilo();
      if (!p.attivo) { await sb.auth.signOut(); throw new Error("Utente disattivato. Rivolgiti al coordinatore."); }
      return p;
    },
    async esci() { await sb.auth.signOut(); },
    async cambiaPassword(pw) {
      ok(await sb.auth.updateUser({ password: pw }));
      ok(await sb.rpc("password_cambiata"));
    },
    async accettaCondizioni() { ok(await sb.rpc("accetta_condizioni")); },
    async impostaAvatar(id) { ok(await sb.rpc("imposta_avatar", { p_avatar: id })); },
    async avatarOccupati() { return ok(await sb.rpc("avatar_occupati")) || []; },
    async impostaMostraAvatar(v) { ok(await sb.rpc("imposta_mostra_avatar", { p_mostra: v })); },
    async corsi() { return ok(await sb.from("corsi").select("*").order("ordine")); },
    async mieiAttestati(uid) {
      return ok(await sb.from("attestati").select("*").eq("utente_id", uid).order("anno", { ascending: false }));
    },
    async salvaAttestato(a) {
      const { id, ...campi } = a;
      if (id) return ok(await sb.from("attestati").update(campi).eq("id", id));
      return ok(await sb.from("attestati").insert(campi));
    },
    async eliminaAttestato(id) { return ok(await sb.from("attestati").delete().eq("id", id)); },
    async tuttiProfili() { return ok(await sb.from("profili").select("*").order("cognome")); },
    async tuttiAttestati() { return ok(await sb.from("attestati").select("*")); },
    async riepilogoAnonimo() { return ok(await sb.rpc("riepilogo_anonimo")); },
    // Gestione personale: le funzioni gp_* rispondono solo al coordinatore (controllo nel database)
    async creaPersona(d) {
      return ok(await sb.rpc("gp_crea_persona", { p_codice: d.codice, p_cognome: d.cognome, p_nome: d.nome, p_ruolo: d.ruolo, p_password: d.password }));
    },
    async impostaAttivo(id, si) { ok(await sb.rpc("gp_imposta_attivo", { p_id: id, p_attivo: si })); },
    async reimpostaPassword(id, pw) { ok(await sb.rpc("gp_reimposta_password", { p_id: id, p_password: pw })); },
    // Chiamata generica alle funzioni del database (usata dal quiz)
    async rpc(nome, arg) { return ok(await sb.rpc(nome, arg)); },
    async biblioteca() { return ok(await sb.from("biblioteca").select("*").order("categoria").order("titolo")); },
    async aggiungiDocumento(v, file) {
      if (v.tipo === "link") return ok(await sb.from("biblioteca").insert(v));
      const sicuro = file.name.normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80);
      const percorso = `${Date.now()}-${sicuro}`;
      ok(await sb.storage.from("biblioteca").upload(percorso, file, { contentType: file.type || undefined }));
      try { return ok(await sb.from("biblioteca").insert({ ...v, percorso, nome_file: file.name })); }
      catch (x) { await sb.storage.from("biblioteca").remove([percorso]); throw x; }
    },
    async eliminaDocumento(v) {
      ok(await sb.from("biblioteca").delete().eq("id", v.id));
      if (v.percorso) await sb.storage.from("biblioteca").remove([v.percorso]);
    },
    async consigli() {
      const { data: { user } } = await sb.auth.getUser();
      const [conteggi, miei] = await Promise.all([sb.rpc("conteggio_consigli"), sb.from("biblioteca_consigli").select("voce_id").eq("utente_id", user.id)]);
      return { conteggi: ok(conteggi) || {}, miei: (ok(miei) || []).map((x) => x.voce_id) };
    },
    async consiglia(voceId, si) {
      if (si) ok(await sb.from("biblioteca_consigli").insert({ voce_id: voceId }));
      else ok(await sb.from("biblioteca_consigli").delete().eq("voce_id", voceId).eq("utente_id", (await sb.auth.getUser()).data.user.id));
    },
    async apriDocumento(v) {
      if (v.tipo === "link") return v.url;
      return ok(await sb.storage.from("biblioteca").createSignedUrl(v.percorso, 3600)).signedUrl;
    },
    // Archivio file generico (usato da Corsi e convegni)
    archivio: {
      async carica(bucket, percorso, file) { ok(await sb.storage.from(bucket).upload(percorso, file, { contentType: file.type || "application/pdf" })); },
      async link(bucket, percorso) { return ok(await sb.storage.from(bucket).createSignedUrl(percorso, 3600)).signedUrl; },
      async rimuovi(bucket, percorsi) { ok(await sb.storage.from(bucket).remove(percorsi)); },
    },
  };
}

function creaApiDemo() {
  const CHIAVE = "portfolio-demo-v10";
  const anno = new Date().getFullYear();
  const iniziale = () => ({
    sessione: null,
    profili: [
      { id: "c001", codice: "C001", avatar: "cane-husky", cognome: "Bianchi", nome: "Marta", ruolo: "coordinatore", attivo: true, deve_cambiare_password: false, consenso_il: null },
      { id: "r001", codice: "R001", avatar: "orso", cognome: "Verdi", nome: "Luca", ruolo: "referente", attivo: true, deve_cambiare_password: false, consenso_il: null },
      { id: "i001", codice: "I001", avatar: "gatto-rosso", cognome: "Rossi", nome: "Giulia", ruolo: "infermiere", attivo: true, deve_cambiare_password: false, consenso_il: null },
      { id: "i002", codice: "I002", avatar: "giraffa", mostra_avatar: true, cognome: "Esposito", nome: "Marco", ruolo: "infermiere", attivo: true, deve_cambiare_password: false, consenso_il: null },
      { id: "i003", codice: "I003", avatar: "panda--occhiali", mostra_avatar: true, cognome: "Romano", nome: "Sara", ruolo: "infermiere", attivo: true, deve_cambiare_password: false, consenso_il: null },
      { id: "o001", codice: "OSP1", avatar: "panda", cognome: "Neri", nome: "Paolo", ruolo: "ospite", attivo: true, deve_cambiare_password: false, consenso_il: null },
    ],
    password: { C001: "demo", R001: "demo", I001: "demo", I002: "demo", I003: "demo", OSP1: "demo" },
    corsi: [
      { id: 1, nome: "ALS", validita_anni: 2, ordine: 10, e_jolly: false },
      { id: 2, nome: "ILS", validita_anni: 2, ordine: 20, e_jolly: false },
      { id: 3, nome: "Master coordinamento", validita_anni: null, ordine: 30, e_jolly: false },
      { id: 4, nome: "Master Area Critica", validita_anni: null, ordine: 40, e_jolly: false },
      { id: 5, nome: "Corso perfezionamento ecografico", validita_anni: null, ordine: 50, e_jolly: false },
      { id: 7, nome: "Istruttore IRC BLSD", validita_anni: null, ordine: 60, e_jolly: false },
      { id: 8, nome: "Istruttore Triage Regione Lombardia", validita_anni: null, ordine: 70, e_jolly: false },
      { id: 9, nome: "ATLS", validita_anni: 4, ordine: 22, e_jolly: false },
      { id: 10, nome: "ATCN", validita_anni: 4, ordine: 24, e_jolly: false },
      { id: 11, nome: "Master Pronto Soccorso", validita_anni: null, ordine: 45, e_jolly: false },
      { id: 12, nome: "Istruttore IRC ALS", validita_anni: null, ordine: 65, e_jolly: false },
      { id: 13, nome: "Trauma Bay", validita_anni: null, ordine: 26, e_jolly: false },
      { id: 14, nome: "Master in Ecografia", validita_anni: null, ordine: 52, e_jolly: false, nota_guida: "Specifica l'ambito ecografico" },
      { id: 15, nome: "Istruttore scuola ecografica infermieristica", validita_anni: null, ordine: 75, e_jolly: false, nota_guida: "Indica la Società scientifica" },
      { id: 6, nome: "Altro", validita_anni: null, ordine: 999, e_jolly: true },
    ],
    attestati: [
      { id: 1, utente_id: "i001", corso_id: 1, anno: anno - 1, ente: "IRC", data_scadenza: `${anno + 1}-03-15` },
      { id: 2, utente_id: "i001", corso_id: 6, descrizione_altro: "PHTC", anno: anno - 3, ente: "IRC", data_scadenza: null },
      { id: 3, utente_id: "i002", corso_id: 2, anno: anno - 3, ente: "IRC", data_scadenza: `${anno - 1}-10-01` },
      { id: 4, utente_id: "i002", corso_id: 4, anno: anno - 5, ente: "Università degli Studi", data_scadenza: null },
      { id: 5, utente_id: "i003", corso_id: 1, anno: anno - 2, ente: "IRC", data_scadenza: dataTra(45) },
      { id: 6, utente_id: "r001", corso_id: 5, anno: anno - 2, ente: "SIEMS", data_scadenza: null },
      { id: 7, utente_id: "c001", corso_id: 3, anno: anno - 8, ente: "Università degli Studi", data_scadenza: null },
    ],
    biblioteca: [
      { id: 100, titolo: "Linee guida ERC (European Resuscitation Council)", categoria: "Linee guida", descrizione: "Sito ufficiale delle linee guida europee sulla rianimazione", tipo: "link", url: "https://www.erc.edu/" },
      { id: 101, titolo: "Italian Resuscitation Council", categoria: "Linee guida", tipo: "link", url: "https://www.ircouncil.it/" },
    ],
    consigli: [{ voce_id: 100, utente_id: "i002" }, { voce_id: 100, utente_id: "r001" }, { voce_id: 101, utente_id: "i003" }],
    prossimoId: 200,
  });
  const carica = () => JSON.parse(localStorage.getItem(CHIAVE) || "null") || iniziale();
  let db = carica();
  const salva = () => localStorage.setItem(CHIAVE, JSON.stringify(db));
  const io = () => db.profili.find((p) => p.id === db.sessione) || null;
  const copia = (x) => JSON.parse(JSON.stringify(x));
  const responsabile = () => ["referente", "coordinatore"].includes(io()?.ruolo);
  return {
    async profilo() { return copia(io()); },
    async accedi(codice, password) {
      const m = codice.trim().toUpperCase();
      if (db.password[m] !== password) throw new Error("Codice o password errata.");
      const p = db.profili.find((x) => x.codice === m);
      if (!p.attivo) throw new Error("Utente disattivato. Rivolgiti al coordinatore.");
      db.sessione = p.id; salva();
      return copia(io());
    },
    async esci() { db.sessione = null; salva(); },
    async cambiaPassword(pw) { const p = io(); db.password[p.codice] = pw; p.deve_cambiare_password = false; p.primo_accesso = false; salva(); },
    async accettaCondizioni() { io().consenso_il ??= new Date().toISOString(); salva(); },
    async impostaAvatar(id) {
      if (!AVATAR.includes(id)) throw new Error("Avatar non valido");
      io().avatar = id; salva();
    },
    async avatarOccupati() { return io().ruolo === "ospite" ? [] : db.profili.filter((p) => p.id !== io().id && p.ruolo !== "ospite").map((p) => p.avatar); },
    async impostaMostraAvatar(v) { io().mostra_avatar = !!v; salva(); },
    async corsi() { return copia(db.corsi); },
    async mieiAttestati(uid) { return copia(db.attestati.filter((a) => a.utente_id === uid)); },
    async salvaAttestato(a) {
      const c = db.corsi.find((x) => x.id === a.corso_id);
      if (c?.e_jolly && !a.descrizione_altro) throw new Error('Per la voce "Altro" indica il nome del corso');
      if (c?.nota_guida && !a.note) throw new Error(`Per questo corso compila le note: ${c.nota_guida}`);
      if (a.id) {
        const i = db.attestati.findIndex((x) => x.id === a.id && x.utente_id === io().id);
        if (i < 0) throw new Error("Operazione non consentita.");
        db.attestati[i] = { ...db.attestati[i], ...a };
      } else {
        db.attestati.push({ ...a, id: db.prossimoId++, utente_id: io().id });
      }
      salva();
    },
    async eliminaAttestato(id) { db.attestati = db.attestati.filter((x) => !(x.id === id && x.utente_id === io().id)); salva(); },
    async tuttiProfili() { if (!responsabile()) throw new Error("Non autorizzato."); return copia(db.profili); },
    async tuttiAttestati() { if (!responsabile()) throw new Error("Non autorizzato."); return copia(db.attestati); },
    async riepilogoAnonimo() {
      if (io().ruolo === "ospite") return null;
      const attivi = db.profili.filter((p) => p.attivo && p.ruolo !== "ospite");
      const corsiOut = [];
      for (const c of db.corsi.filter((x) => !x.e_jolly)) {
        const ultimi = attivi.map((p) => ({ p, a: db.attestati.filter((a) => a.utente_id === p.id && a.corso_id === c.id).sort((x, y) => y.anno - x.anno)[0] })).filter((x) => x.a);
        if (ultimi.length) corsiOut.push({ corso_id: c.id, n: ultimi.length,
          scaduti: ultimi.filter((x) => stato(x.a) === "scaduto").length,
          in_scadenza: ultimi.filter((x) => stato(x.a) === "in-scadenza").length,
          icone: ultimi.filter((x) => x.p.mostra_avatar).map((x) => x.p.avatar) });
      }
      const jolly = db.attestati.filter((a) => db.corsi.find((c) => c.id === a.corso_id)?.e_jolly && attivi.some((p) => p.id === a.utente_id));
      const chi = attivi.filter((p) => jolly.some((a) => a.utente_id === p.id));
      return { totale: attivi.length, corsi: corsiOut, altri: jolly.length, altri_persone: chi.length,
        altri_icone: chi.filter((p) => p.mostra_avatar).map((p) => p.avatar) };
    },
    async creaPersona(d) {
      if (io()?.ruolo !== "coordinatore") throw new Error("Funzione riservata al coordinatore.");
      const codice = d.codice.trim().toUpperCase();
      if (!/^[A-Z0-9]{1,20}$/.test(codice)) throw new Error("Codice non valido: solo lettere e numeri, senza spazi.");
      if (!["infermiere", "referente", "ospite"].includes(d.ruolo)) throw new Error("Ruolo non valido.");
      if ((d.ruolo === "ospite") !== codice.startsWith("OSP")) throw new Error("I codici degli ospiti, e solo quelli, iniziano con OSP.");
      if ((d.password || "").length < 4) throw new Error("La password provvisoria deve avere almeno 4 caratteri.");
      const c = db.profili.find((p) => p.codice === codice);
      if (c) throw new Error(`Il codice ${codice} è già usato da ${c.cognome} ${c.nome}.`);
      const p = { id: "n" + db.prossimoId++, codice, cognome: d.cognome, nome: d.nome, ruolo: d.ruolo, attivo: true,
        avatar: AVATAR[Math.floor(Math.random() * AVATAR.length)], deve_cambiare_password: false, primo_accesso: true, consenso_il: null };
      db.profili.push(p); db.password[codice] = d.password; salva();
      return copia(p);
    },
    async impostaAttivo(id, si) {
      if (io()?.ruolo !== "coordinatore") throw new Error("Funzione riservata al coordinatore.");
      const p = db.profili.find((x) => x.id === id);
      if (p.id === io().id || p.ruolo === "coordinatore") throw new Error("Operazione non consentita.");
      p.attivo = !!si; salva();
    },
    async reimpostaPassword(id, pw) {
      if (io()?.ruolo !== "coordinatore") throw new Error("Funzione riservata al coordinatore.");
      const p = db.profili.find((x) => x.id === id);
      if (p.id === io().id || p.ruolo === "coordinatore") throw new Error("Operazione non consentita.");
      db.password[p.codice] = pw; p.primo_accesso = true; salva();
    },
    async biblioteca() { return copia((db.biblioteca || []).filter((v) => io().ruolo !== "ospite" || v.tipo === "link")); },
    async aggiungiDocumento(v, file) {
      if (!responsabile()) throw new Error("Solo coordinatore e referenti possono aggiungere documenti.");
      const voce = { ...v, id: db.prossimoId++, creato_da: io().id, creato_il: new Date().toISOString() };
      if (v.tipo === "file") {
        if (file.size > 1.5e6) throw new Error("In modalità prova i file devono essere sotto 1,5 MB.");
        voce.dati = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(file); });
        voce.percorso = file.name; voce.nome_file = file.name;
      }
      (db.biblioteca ||= []).push(voce); salva();
    },
    async consigli() {
      const c = db.consigli || [], conteggi = {};
      c.forEach((x) => { conteggi[x.voce_id] = (conteggi[x.voce_id] || 0) + 1; });
      return { conteggi, miei: c.filter((x) => x.utente_id === io().id).map((x) => x.voce_id) };
    },
    async consiglia(voceId, si) {
      db.consigli = (db.consigli || []).filter((x) => !(x.voce_id === voceId && x.utente_id === io().id));
      if (si) db.consigli.push({ voce_id: voceId, utente_id: io().id });
      salva();
    },
    async eliminaDocumento(v) { if (!responsabile()) throw new Error("Non autorizzato."); db.biblioteca = (db.biblioteca || []).filter((x) => x.id !== v.id); salva(); },
    async apriDocumento(v) {
      if (v.tipo === "link") return v.url;
      const d = (db.biblioteca || []).find((x) => x.id === v.id);
      const blob = await (await fetch(d.dati)).blob();
      return URL.createObjectURL(blob);
    },
    reset() { localStorage.removeItem(CHIAVE); db = carica(); },
  };
}

function traduciErrore(msg) {
  if (/Invalid login credentials/i.test(msg)) return "Codice o password errata.";
  if (/should be at least/i.test(msg)) return "La password è troppo corta.";
  if (/same.*password|different from the old/i.test(msg)) return "La nuova password deve essere diversa da quella iniziale.";
  if (/row-level security/i.test(msg)) return "Operazione non consentita.";
  if (/banned/i.test(msg)) return "Utente disattivato. Rivolgiti al coordinatore.";
  return msg;
}

// =====================================================================
// Utilità
// =====================================================================
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function dataTra(giorni) { const d = new Date(); d.setDate(d.getDate() + giorni); return d.toISOString().slice(0, 10); }
const fmtData = (iso) => (iso ? iso.split("-").reverse().join("/") : "");
// Cella con etichetta: sul telefono le tabelle diventano schede
const cella = (etichetta, valore) => `<td data-label="${etichetta}"${valore === "" || valore == null ? ' class="vuota"' : ""}>${valore ?? ""}</td>`;
const persona = (p, dim = 26) => `<span class="persona">${svgAvatar(p.avatar, dim)}${esc(p.cognome)} ${esc(p.nome)}</span>`;
const ETICHETTE_STATO = { valido: "Valido", "in-scadenza": "In scadenza", scaduto: "Scaduto", nessuna: "Senza scadenza", rinnovato: "Rinnovato" };
const ETICHETTE_RUOLO = { infermiere: "Infermiere", referente: "Referente", coordinatore: "Coordinatore", ospite: "Ospite" };
// Ospite: esterno al reparto. I permessi veri sono nel database (18_profilo_ospite.sql)
const ospite = () => io?.ruolo === "ospite";
const SCHEDE_OSPITE = ["home", "quiz", "casi", "allenamento", "biblioteca", "info"];

function stato(a) {
  if (!a.data_scadenza) return "nessuna";
  const oggi = new Date().toISOString().slice(0, 10);
  if (a.data_scadenza < oggi) return "scaduto";
  if (a.data_scadenza <= dataTra(PREAVVISO)) return "in-scadenza";
  return "valido";
}
// Un attestato e' "rinnovato" se la stessa persona ha un attestato piu' recente dello stesso corso
function statoIn(a, lista) {
  if (!mappaCorsi[a.corso_id]?.e_jolly && lista.some((b) => b !== a && b.id !== a.id && b.utente_id === a.utente_id &&
      b.corso_id === a.corso_id && (b.anno > a.anno || (b.anno === a.anno && String(b.data_scadenza) > String(a.data_scadenza))))) {
    return "rinnovato";
  }
  return stato(a);
}
const badge = (s) => `<span class="badge stato-${s}">${ETICHETTE_STATO[s]}</span>`;
const mostra = (el, si) => { el.hidden = !si; };

// =====================================================================
// Stato dell'app
// =====================================================================
let api, io, corsi = [], mappaCorsi = {}, miei = [], tutti = [], persone = [];
const nomeCorso = (a) => {
  const c = mappaCorsi[a.corso_id];
  return c?.e_jolly ? `Altro: ${a.descrizione_altro || ""}` : c?.nome || "?";
};

async function avvio() {
  preparaStilePro();
  mostra($("#avviso-demo"), DEMO);
  $("#struttura").textContent = CFG.NOME_STRUTTURA ? `· ${CFG.NOME_STRUTTURA}` : "";
  try {
    api = DEMO ? creaApiDemo() : await creaApiSupabase();
    io = await api.profilo();
  } catch (e) {
    io = null;
    $("#errore-login").textContent = e.message;
  }
  instrada();
}

async function instrada() {
  ["#vista-login", "#vista-consenso", "#vista-password", "#vista-principale", "#avviso-uso", "#autore-login"].forEach((s) => mostra($(s), false));
  mostra($("#firma-pagine"), true); // fuori dalla pagina di accesso: solo il nome
  mostra($("#barra"), !!io);
  document.documentElement.classList.toggle("ospite", ospite()); // nasconde i testi .no-ospite
  mostra($("#btn-password"), true); impostaVistaPassword(false);
  if (!io) { applicaStilePro(null, CFG); mostra($("#vista-login"), true); mostra($("#avviso-uso"), true); mostra($("#autore-login"), true); mostra($("#firma-pagine"), false); return; }
  mostra($("#avviso-uso"), false);
  $("#utente-nome").textContent = `${io.nome} ${io.cognome}`;
  $("#btn-avatar").innerHTML = svgAvatar(io.avatar, 34);
  $("#utente-ruolo").textContent = ETICHETTE_RUOLO[io.ruolo];
  applicaStilePro(io, CFG);
  // Consenso: una sola volta. Se la colonna non c'e' ancora nel database (SQL non eseguito) non si blocca nessuno.
  if ("consenso_il" in io && !io.consenso_il) { mostra($("#btn-password"), false); mostra($("#vista-consenso"), true); return; }
  if (io.primo_accesso) { apriPrimoAccesso(); return; }

  corsi = await api.corsi();
  mappaCorsi = Object.fromEntries(corsi.map((c) => [c.id, c]));
  corsi.sort((a, b) => a.ordine - b.ordine);
  $("#form-attestato [name=corso_id]").innerHTML =
    `<option value="">Seleziona...</option>` + corsi.map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join("");
  $("#f-corso").innerHTML = `<option value="">Tutti i corsi</option>` +
    corsi.filter((c) => !c.e_jolly).map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join("") +
    `<option value="altro">Altro</option>`;
  const resp = ["referente", "coordinatore"].includes(io.ruolo);
  mostra($('.schede [data-scheda="miei"]'), !ospite());
  mostra($("#scheda-panoramica"), !ospite()); // il riepilogo (anonimo per gli infermieri) e' per tutti
  mostra($("#scheda-cambi"), !ospite() && visibileA(io.ruolo, CFG)); // in prova: solo per chi e' in CAMBI_TURNO_VISIBILE_A
  mostra($("#scheda-personale"), io.ruolo === "coordinatore");
  mostra($("#scheda-quiz"), false);
  const conHome = homeVisibile();
  mostra($("#scheda-home"), conHome); // in prova: solo per chi e' in HOME_VISIBILE_A
  $("#icona-periodo").textContent = conHome && !stileProAttivo() ? iconaPeriodo() + " " : "";
  azzeraAnteprima(); statoQuizHome = { visibile: false }; casiHome = { visibile: false }; allenamentoHome = false; segnalazioniHome = false;
  mostra($("#scheda-segnalazioni"), false);
  mostra($("#scheda-casi"), false);
  mostra($("#scheda-allenamento"), false);
  mostra($("#scheda-convegni"), false); convegniHome = null;
  mostra($("#vista-principale"), true);
  cambiaScheda(conHome ? "home" : "miei");
  // Quiz del giorno: la scheda compare solo se il database lo consente (in prova: coordinatore)
  statoQuiz({ demo: DEMO, rpc: (n, a) => api.rpc(n, a), profilo: io }).then((q) => {
    mostra($("#scheda-quiz"), q.visibile);
    mostra($("#qz-bollino"), q.daFare);
    statoQuizHome = q; aggiornaHome();
  });
  // Segnalazioni e proposte: anche qui decide il database (in prova: coordinatore)
  if (!ospite()) statoSegnalazioni({ demo: DEMO, rpc: (n, a) => api.rpc(n, a), profilo: io,
    avvisaCoordinatore: (id) => motoreCambiTurno({ demo: false, url: CFG.CAMBI_TURNO_URL, token: () => api.token?.() }).chiama("segnalazione", { id }) }).then((s) => {
    mostra($("#scheda-segnalazioni"), s.visibile);
    segnalazioniHome = !!s.visibile; aggiornaHome();
  });
  // Casi clinici: decide il database (all'inizio: coordinatore e referenti)
  statoCasi({ demo: DEMO, rpc: (n, a) => api.rpc(n, a), profilo: io }).then((c) => {
    mostra($("#scheda-casi"), c.visibile);
    casiHome = c; aggiornaHome();
  });
  // Allenamento: decide il database (all'inizio: coordinatore e referenti). Applica anche i premi scelti.
  statoAllenamento({ demo: DEMO, rpc: (n, a) => api.rpc(n, a), profilo: io }).then((a) => {
    mostra($("#scheda-allenamento"), a.visibile);
    allenamentoHome = !!a.visibile; aggiornaHome();
  });
  // Corsi e convegni: bacheca per tutti (si nasconde solo se il database non e' ancora pronto)
  if (!ospite()) statoConvegni({ demo: DEMO, rpc: (n, a) => api.rpc(n, a), archivio: api.archivio, profilo: io }).then((c) => {
    mostra($("#scheda-convegni"), c.visibile);
    convegniHome = c.visibile ? c.prossimi : null; aggiornaHome();
  });
  avviaControlloBiblioteca();
  if (ospite()) miei = []; else await caricaMiei();
  aggiornaHome();
}

// =====================================================================
// Home a tema stagionale
// =====================================================================
let statoQuizHome = { visibile: false }, casiHome = { visibile: false }, allenamentoHome = false, segnalazioniHome = false, convegniHome = null;
const homeVisibile = () => (CFG.HOME_VISIBILE_A || ["coordinatore"]).includes(io?.ruolo);

function aggiornaHome() {
  if ($("#home-contenuto").hidden) return;
  // solo l'attestato piu' recente di ogni corso conta per le scadenze
  const attivi = miei.map((a) => ({ a, s: statoIn(a, miei) })).filter((x) => x.s === "scaduto" || x.s === "in-scadenza");
  attivi.sort((x, y) => String(x.a.data_scadenza).localeCompare(String(y.a.data_scadenza)));
  disegnaHome({
    io, svgAvatar, miei: miei.length,
    stati: {
      scaduti: attivi.filter((x) => x.s === "scaduto").length,
      inScadenza: attivi.filter((x) => x.s === "in-scadenza").length,
      lista: attivi.map((x) => ({ stato: x.s, nome: nomeCorso(x.a), data: fmtData(x.a.data_scadenza) })),
    },
    quiz: statoQuizHome,
    casi: { visibile: !!casiHome.visibile, daFare: casiHome.visibile ? casiDaFare() : 0 },
    allenamento: allenamentoHome,
    cambi: !ospite() && visibileA(io.ruolo, CFG),
    ospite: ospite(),
    segnalazioni: segnalazioniHome,
    biblioteca: nuoviBiblioteca,
    convegni: convegniHome,
    coordinatore: io.ruolo === "coordinatore",
  });
}

function cambiaScheda(nome) {
  if (ospite() && !SCHEDE_OSPITE.includes(nome)) nome = "home";
  document.querySelectorAll(".schede button").forEach((b) => b.classList.toggle("attiva", b.dataset.scheda === nome));
  mostra($("#home-contenuto"), nome === "home");
  if (nome === "home") aggiornaHome();
  mostra($("#scheda-miei"), nome === "miei");
  mostra($("#scheda-panoramica-contenuto"), nome === "panoramica");
  if (nome !== "biblioteca") segnatiNuovi.clear();
  mostra($("#scheda-biblioteca"), nome === "biblioteca");
  mostra($("#scheda-cambi-contenuto"), nome === "cambi");
  mostra($("#scheda-personale-contenuto"), nome === "personale");
  if (nome === "personale") apriPersonale({ api, io, demo: DEMO, cfg: CFG, token: () => api.token?.() });
  mostra($("#scheda-quiz-contenuto"), nome === "quiz");
  if (nome === "quiz") apriQuiz();
  mostra($("#scheda-segnalazioni-contenuto"), nome === "segnalazioni");
  if (nome === "segnalazioni") apriSegnalazioni();
  mostra($("#scheda-casi-contenuto"), nome === "casi");
  if (nome === "casi") apriCasi();
  mostra($("#scheda-allenamento-contenuto"), nome === "allenamento");
  if (nome === "allenamento") apriAllenamento();
  mostra($("#scheda-convegni-contenuto"), nome === "convegni");
  if (nome === "convegni") apriConvegni($("#scheda-convegni-contenuto"));
  mostra($("#scheda-info-contenuto"), nome === "info");
  if (nome === "info") apriInfo($("#scheda-info-contenuto"));
  if (nome === "cambi") apriCambiTurno({ demo: DEMO, url: CFG.CAMBI_TURNO_URL, token: () => api.token?.(), profilo: io });
  if (nome === "panoramica") caricaPanoramica();
  if (nome === "biblioteca") caricaBiblioteca();
}

// =====================================================================
// I miei corsi
// =====================================================================
async function caricaMiei() {
  miei = await api.mieiAttestati(io.id);
  miei.sort((a, b) => b.anno - a.anno || (mappaCorsi[a.corso_id]?.ordine ?? 0) - (mappaCorsi[b.corso_id]?.ordine ?? 0));
  const el = $("#lista-miei");
  if (!miei.length) { el.innerHTML = `<p class="vuoto">Non hai ancora inserito corsi.</p>`; return; }
  el.innerHTML = `<div class="scorri"><table class="schede-mobile">
    <tr><th>Corso</th><th>Anno</th><th>Ente</th><th>Scadenza</th><th>Stato</th><th></th></tr>
    ${miei.map((a) => `<tr>
      <td class="titolo-scheda">${esc(nomeCorso(a))}${a.note ? `<br><small class="nota">${esc(a.note)}</small>` : ""}</td>
      ${cella("Anno", a.anno)}${cella("Ente", esc(a.ente))}${cella("Scadenza", fmtData(a.data_scadenza))}${cella("Stato", badge(statoIn(a, miei)))}
      <td class="azioni-riga">
        ${mappaCorsi[a.corso_id]?.validita_anni && statoIn(a, miei) !== "rinnovato" ? `<button class="piccolo" data-rinnova="${a.id}">Rinnova</button>` : ""}
        <button class="piccolo secondario" data-modifica="${a.id}">Modifica</button>
        <button class="piccolo pericolo" data-elimina="${a.id}">Elimina</button>
      </td></tr>`).join("")}
  </table></div>`;
}

function aggiornaCampoAltro() {
  const c = mappaCorsi[$("#form-attestato [name=corso_id]").value];
  mostra($("#campo-altro"), !!c?.e_jolly);
  $("#form-attestato [name=descrizione_altro]").required = !!c?.e_jolly;
  // Alcuni corsi chiedono un dettaglio obbligatorio nelle note
  const note = $("#form-attestato [name=note]");
  note.required = !!c?.nota_guida;
  note.placeholder = c?.nota_guida || "";
  $("#etichetta-note").textContent = c?.nota_guida ? `(obbligatorie: ${c.nota_guida.toLowerCase()})` : "(facoltative)";
}

// Suggerisce la scadenza per i corsi che scadono (es. ALS/ILS ogni 2 anni)
function suggerisciScadenza() {
  const f = $("#form-attestato");
  const c = mappaCorsi[f.corso_id.value];
  const anno = parseInt(f.anno.value, 10);
  if (c?.validita_anni && anno && !f.data_scadenza.value && !f.id.value) {
    f.data_scadenza.value = `${anno + c.validita_anni}-12-31`;
  }
}

function resetForm() {
  const f = $("#form-attestato");
  f.reset(); f.id.value = "";
  $("#titolo-form").textContent = "Aggiungi un corso o attestato";
  $("#btn-salva").textContent = "Aggiungi";
  mostra($("#btn-annulla"), false);
  $("#errore-attestato").textContent = "";
  aggiornaCampoAltro();
}

// Rinnovo: nuovo attestato dello stesso corso; quello vecchio resta come storico
function rinnova(id) {
  const a = miei.find((x) => x.id === id); if (!a) return;
  resetForm();
  const f = $("#form-attestato");
  const anno = new Date().getFullYear();
  f.corso_id.value = a.corso_id; f.anno.value = anno; f.ente.value = a.ente || "";
  aggiornaCampoAltro(); suggerisciScadenza();
  $("#titolo-form").textContent = `Rinnovo ${nomeCorso(a)}: controlla anno e scadenza`;
  f.scrollIntoView({ behavior: "smooth" });
}

function modifica(id) {
  const a = miei.find((x) => x.id === id); if (!a) return;
  const f = $("#form-attestato");
  f.id.value = a.id; f.corso_id.value = a.corso_id; f.descrizione_altro.value = a.descrizione_altro || "";
  f.anno.value = a.anno; f.ente.value = a.ente || ""; f.data_scadenza.value = a.data_scadenza || ""; f.note.value = a.note || "";
  aggiornaCampoAltro();
  $("#titolo-form").textContent = "Modifica attestato";
  $("#btn-salva").textContent = "Salva modifiche";
  mostra($("#btn-annulla"), true);
  f.scrollIntoView({ behavior: "smooth" });
}

// =====================================================================
// Panoramica (referenti e coordinatore)
// =====================================================================
let anonimo = null;
async function caricaPanoramica() {
  const resp = ["referente", "coordinatore"].includes(io.ruolo);
  // Gli infermieri vedono solo il riepilogo anonimo; quadro ed elenco restano ai responsabili
  mostra($("#matrice").closest(".card"), resp);
  mostra($("#lista-tutti").closest(".card"), resp);
  $("#nota-riepilogo").textContent = resp
    ? "Tocca un riquadro per vedere chi ha quel corso."
    : "Riepilogo anonimo del reparto. Tocca un riquadro: vedrai le icone dei colleghi che hanno scelto di mostrarla, mai i nomi.";
  if (!resp) { anonimo = await api.riepilogoAnonimo(); return disegnaRiepilogoAnonimo(); }
  [persone, tutti] = await Promise.all([api.tuttiProfili(), api.tuttiAttestati()]);
  persone = persone.filter((p) => p.attivo && p.ruolo !== "ospite"); // gli ospiti non sono del reparto
  disegnaRiepilogo(); disegnaMatrice(); disegnaLista();
}

// Attestato piu' recente per persona e corso
function piuRecente(uid, corsoId) {
  return tutti.filter((a) => a.utente_id === uid && a.corso_id === corsoId)
    .sort((a, b) => b.anno - a.anno || String(b.data_scadenza).localeCompare(String(a.data_scadenza)))[0];
}

function disegnaRiepilogo() {
  const tessere = corsi.filter((c) => !c.e_jolly).map((c) => {
    const ultimi = persone.map((p) => piuRecente(p.id, c.id)).filter(Boolean);
    const scaduti = ultimi.filter((a) => stato(a) === "scaduto").length;
    const inScad = ultimi.filter((a) => stato(a) === "in-scadenza").length;
    const dett = c.validita_anni ? `${scaduti} scaduti · ${inScad} in scadenza` : "nessuna scadenza";
    return `<button class="tessera" data-tessera="${c.id}"><div class="nome">${esc(c.nome)}</div>
      <div class="numero">${ultimi.length}<small style="font-size:.9rem;color:var(--grigio)"> / ${persone.length}</small></div>
      <div class="dettaglio">${dett}</div></button>`;
  });
  const altri = tutti.filter((a) => mappaCorsi[a.corso_id]?.e_jolly && persone.some((p) => p.id === a.utente_id)).length;
  tessere.push(`<button class="tessera" data-tessera="altro"><div class="nome">Altri corsi</div><div class="numero">${altri}</div><div class="dettaglio">attestati inseriti</div></button>`);
  $("#riepilogo").innerHTML = tessere.join("");
}

// ----- Versione anonima (infermieri) -----
function disegnaRiepilogoAnonimo() {
  const { totale = 0, corsi: conteggi = [], altri = 0 } = anonimo || {};
  const tessere = corsi.filter((c) => !c.e_jolly).map((c) => {
    const v = conteggi.find((x) => x.corso_id === c.id) || { n: 0, scaduti: 0, in_scadenza: 0 };
    const dett = c.validita_anni ? `${v.scaduti} scaduti · ${v.in_scadenza} in scadenza` : "nessuna scadenza";
    return `<button class="tessera" data-anonimo="${c.id}"><div class="nome">${esc(c.nome)}</div>
      <div class="numero">${v.n}<small style="font-size:.9rem;color:var(--grigio)"> / ${totale}</small></div>
      <div class="dettaglio">${dett}</div></button>`;
  });
  tessere.push(`<button class="tessera" data-anonimo="altro"><div class="nome">Altri corsi</div><div class="numero">${altri}</div><div class="dettaglio">attestati inseriti</div></button>`);
  $("#riepilogo").innerHTML = tessere.join("");
}

// Popup anonimo: solo le icone di chi ha acconsentito, gli altri sono solo contati
function apriElencoAnonimo(chiave) {
  const r = anonimo || {};
  let titolo, n, icone;
  if (chiave === "altro") { titolo = "Altri corsi"; n = r.altri_persone || 0; icone = r.altri_icone || []; }
  else {
    const v = (r.corsi || []).find((x) => String(x.corso_id) === String(chiave)) || { n: 0, icone: [] };
    titolo = mappaCorsi[chiave]?.nome || ""; n = v.n; icone = v.icone || [];
  }
  const nascosti = n - icone.length;
  $("#scheda-contenuto").innerHTML = `<h2>${esc(titolo)}</h2>
    <p class="nota">${n} ${n === 1 ? "collega" : "colleghi"} in tutto.</p>
    ${n === 0 ? `<p class="vuoto">Nessuno ha ancora inserito questo corso.</p>` : ""}
    ${icone.length ? `<div class="icone-anonime">${icone.map((a) => `<span class="icona-anonima" title="${esc(nomeAvatar(a))}">${svgAvatar(a, 48)}</span>`).join("")}</div>` : ""}
    ${nascosti > 0 ? `<p class="nota">${nascosti === 1 ? "1 collega preferisce" : nascosti + " colleghi preferiscono"} non mostrare la propria icona.</p>` : ""}
    <p class="nota">Ognuno decide se mostrare la propria icona toccando la sua icona in alto. I nomi non sono mai visibili.</p>`;
  mostra($("#popup-scheda"), true);
}

// Elenco delle persone che hanno un certo corso (tocco su un riquadro del riepilogo)
function apriElencoCorso(chiave) {
  const pmap = Object.fromEntries(persone.map((p) => [p.id, p]));
  const ordina = (x, y) => x.p.cognome.localeCompare(y.p.cognome) || x.p.nome.localeCompare(y.p.nome);
  let titolo, righe;
  if (chiave === "altro") {
    titolo = "Altri corsi";
    righe = tutti.filter((a) => mappaCorsi[a.corso_id]?.e_jolly && pmap[a.utente_id])
      .map((a) => ({ a, p: pmap[a.utente_id], s: stato(a) }))
      .sort((x, y) => String(x.a.descrizione_altro).localeCompare(String(y.a.descrizione_altro)) || ordina(x, y));
  } else {
    const c = mappaCorsi[chiave]; titolo = c.nome;
    righe = persone.map((p) => ({ a: piuRecente(p.id, c.id), p })).filter((r) => r.a)
      .map((r) => ({ ...r, s: stato(r.a) })).sort(ordina);
  }
  $("#scheda-contenuto").innerHTML = `<h2>${esc(titolo)}</h2>
    <p class="nota">${righe.length} ${righe.length === 1 ? "persona" : "persone"}. Tocca un nome per aprire la scheda.</p>
    ${!righe.length ? `<p class="vuoto">Nessuno ha ancora inserito questo corso.</p>` : `<table class="schede-mobile">
      <tr><th>Persona</th>${chiave === "altro" ? "<th>Corso</th>" : ""}<th>Anno</th><th>Scadenza</th><th>Stato</th></tr>
      ${righe.map((r) => `<tr><td class="titolo-scheda"><button class="link-persona" data-persona="${r.p.id}">${persona(r.p, 22)}</button></td>
        ${chiave === "altro" ? cella("Corso", esc(r.a.descrizione_altro)) : ""}${cella("Anno", r.a.anno)}${cella("Scadenza", fmtData(r.a.data_scadenza))}${cella("Stato", badge(r.s))}</tr>`).join("")}
    </table>`}`;
  mostra($("#popup-scheda"), true);
}

function disegnaMatrice() {
  const cols = corsi.filter((c) => !c.e_jolly);
  $("#matrice").innerHTML = `<table class="matrice">
    <tr><th>Persona</th><th>Cod.</th>${cols.map((c) => `<th class="centro">${esc(c.nome)}</th>`).join("")}<th>Altri corsi</th></tr>
    ${persone.map((p) => `<tr><td><button class="link-persona" data-persona="${p.id}">${persona(p)}</button></td><td>${esc(p.codice)}</td>
      ${cols.map((c) => {
        const a = piuRecente(p.id, c.id);
        if (!a) return `<td class="centro vuoto">—</td>`;
        const s = stato(a);
        return `<td class="centro"><span class="badge stato-${s === "nessuna" ? "valido" : s}" title="${ETICHETTE_STATO[s]}${a.data_scadenza ? " · scade " + fmtData(a.data_scadenza) : ""}">${a.anno}</span></td>`;
      }).join("")}
      <td class="altri">${tutti.filter((a) => a.utente_id === p.id && mappaCorsi[a.corso_id]?.e_jolly)
        .sort((x, y) => y.anno - x.anno)
        .map((a) => `<span class="chip">${esc(a.descrizione_altro)} ${a.anno}</span>`).join("") || "—"}</td></tr>`).join("")}
  </table>`;
}

function righeFiltrate() {
  const testo = $("#f-testo").value.trim().toLowerCase();
  const corso = $("#f-corso").value, st = $("#f-stato").value, anno = $("#f-anno").value;
  const pmap = Object.fromEntries(persone.map((p) => [p.id, p]));
  return tutti
    .filter((a) => pmap[a.utente_id])
    .map((a) => ({ ...a, p: pmap[a.utente_id], s: statoIn(a, tutti) }))
    .filter((r) => !testo || `${r.p.cognome} ${r.p.nome} ${r.p.codice}`.toLowerCase().includes(testo))
    .filter((r) => !corso || (corso === "altro" ? mappaCorsi[r.corso_id]?.e_jolly : String(r.corso_id) === corso))
    .filter((r) => !st || r.s === st)
    .filter((r) => !anno || String(r.anno) === anno)
    .sort((a, b) => a.p.cognome.localeCompare(b.p.cognome) || a.p.nome.localeCompare(b.p.nome) || b.anno - a.anno);
}

function disegnaLista() {
  const righe = righeFiltrate();
  $("#lista-tutti").innerHTML = !righe.length ? `<p class="vuoto">Nessun attestato con questi filtri.</p>` : `<table class="schede-mobile">
    <tr><th>Cognome e nome</th><th>Cod.</th><th>Corso</th><th>Anno</th><th>Ente</th><th>Scadenza</th><th>Stato</th></tr>
    ${righe.map((r) => `<tr><td class="titolo-scheda"><button class="link-persona" data-persona="${r.p.id}">${persona(r.p, 22)}</button></td>${cella("Codice", esc(r.p.codice))}
      ${cella("Corso", esc(nomeCorso(r)))}${cella("Anno", r.anno)}${cella("Ente", esc(r.ente))}${cella("Scadenza", fmtData(r.data_scadenza))}${cella("Stato", badge(r.s))}</tr>`).join("")}
  </table><p class="nota">${righe.length} attestati</p>`;
}

function esportaCsv() {
  const cella = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const intest = ["Codice", "Cognome", "Nome", "Ruolo", "Corso", "Anno", "Ente", "Scadenza", "Stato", "Note"];
  const righe = righeFiltrate().map((r) => [r.p.codice, r.p.cognome, r.p.nome, ETICHETTE_RUOLO[r.p.ruolo], nomeCorso(r),
    r.anno, r.ente, fmtData(r.data_scadenza), ETICHETTE_STATO[r.s], r.note]);
  // Separatore ; e BOM: Excel in italiano lo apre correttamente
  const csv = "﻿" + [intest, ...righe].map((r) => r.map(cella).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: `portfolio_corsi_${new Date().toISOString().slice(0, 10)}.csv` });
  link.click(); URL.revokeObjectURL(url);
}

// =====================================================================
// Scheda personale (sola lettura, per coordinatore e referenti)
// =====================================================================
function apriScheda(uid) {
  const p = persone.find((x) => x.id === uid); if (!p) return;
  const suoi = tutti.filter((a) => a.utente_id === uid)
    .sort((a, b) => (mappaCorsi[a.corso_id]?.ordine ?? 0) - (mappaCorsi[b.corso_id]?.ordine ?? 0) || b.anno - a.anno);
  $("#scheda-contenuto").innerHTML = `
    <div class="scheda-testa">${svgAvatar(p.avatar, 64)}
      <div><h2>${esc(p.cognome)} ${esc(p.nome)}</h2>
      <div class="nota">Codice ${esc(p.codice)} · ${ETICHETTE_RUOLO[p.ruolo]}</div></div></div>
    ${!suoi.length ? `<p class="vuoto">Nessun corso inserito.</p>` : `<table class="schede-mobile">
      <tr><th>Corso</th><th>Anno</th><th>Ente</th><th>Scadenza</th><th>Stato</th></tr>
      ${suoi.map((a) => `<tr><td class="titolo-scheda">${esc(nomeCorso(a))}${a.note ? `<br><small class="nota">${esc(a.note)}</small>` : ""}</td>
        ${cella("Anno", a.anno)}${cella("Ente", esc(a.ente))}${cella("Scadenza", fmtData(a.data_scadenza))}${cella("Stato", badge(statoIn(a, suoi)))}</tr>`).join("")}
    </table>`}
    <p class="nota">Sola consultazione: i dati li inserisce e modifica solo l'interessato.</p>`;
  mostra($("#popup-scheda"), true);
}
$("#scheda-panoramica-contenuto").addEventListener("click", (e) => {
  const b = e.target.closest("[data-persona]"); if (b) return apriScheda(b.dataset.persona);
  const an = e.target.closest("[data-anonimo]"); if (an) return apriElencoAnonimo(an.dataset.anonimo);
  const t = e.target.closest("[data-tessera]"); if (t) return apriElencoCorso(t.dataset.tessera);
});
// Dall'elenco di un corso si passa alla scheda della persona
$("#scheda-contenuto").addEventListener("click", (e) => {
  const b = e.target.closest("[data-persona]"); if (b) apriScheda(b.dataset.persona);
});
$("#btn-chiudi-scheda").addEventListener("click", () => mostra($("#popup-scheda"), false));
$("#popup-scheda").addEventListener("click", (e) => { if (e.target.id === "popup-scheda") mostra($("#popup-scheda"), false); });

// =====================================================================
// Scelta dell'avatar
// =====================================================================
async function apriSceltaAvatar() {
  $("#errore-avatar").textContent = "";
  $("#mostra-avatar").checked = !!io.mostra_avatar;
  let occupati = [];
  try { occupati = await api.avatarOccupati(); } catch (x) { $("#errore-avatar").textContent = x.message; }
  const presi = new Set(occupati);
  const bottone = (id) => {
    const preso = presi.has(id) && id !== io.avatar;
    return `<button data-avatar="${id}" class="${id === io.avatar ? "scelto" : preso ? "usato" : ""}">${svgAvatar(id, 56)}${esc(nomeAvatar(id))}${preso ? "<small>già usato da un collega</small>" : ""}</button>`;
  };
  const em = AVATAR.filter(eEmergenza), an = AVATAR.filter((id) => !eEmergenza(id));
  $("#griglia-avatar").innerHTML =
    `<h3 class="gruppo-icone">Emergenza (${em.length})</h3>` + em.map(bottone).join("") +
    `<h3 class="gruppo-icone">Animali (${an.length})</h3>` + an.map(bottone).join("");
  mostra($("#scelta-avatar"), true);
  $("#scelta-avatar").scrollIntoView({ behavior: "smooth" });
}
$("#mostra-avatar").addEventListener("change", async (e) => {
  try { await api.impostaMostraAvatar(e.target.checked); io.mostra_avatar = e.target.checked;
    $("#avviso-ok").textContent = e.target.checked ? "La tua icona ora è visibile ai colleghi." : "La tua icona non è più visibile ai colleghi.";
    mostra($("#avviso-ok"), true); setTimeout(() => mostra($("#avviso-ok"), false), 4000); }
  catch (x) { e.target.checked = !e.target.checked; $("#errore-avatar").textContent = x.message; }
});

$("#btn-avatar").addEventListener("click", () => {
  if (!io) return;
  $("#scelta-avatar").hidden ? apriSceltaAvatar() : mostra($("#scelta-avatar"), false);
});
$("#btn-chiudi-avatar").addEventListener("click", () => mostra($("#scelta-avatar"), false));
$("#griglia-avatar").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-avatar]"); if (!b || b.disabled) return;
  try {
    await api.impostaAvatar(b.dataset.avatar);
    io.avatar = b.dataset.avatar;
    $("#btn-avatar").innerHTML = svgAvatar(io.avatar, 34);
    applicaPremi(); // eventuale icona premio o cornice dell'Allenamento
    mostra($("#scelta-avatar"), false);
    if (!$("#scheda-panoramica-contenuto").hidden) caricaPanoramica();
  } catch (x) { $("#errore-avatar").textContent = x.message; }
});

// =====================================================================
// Eventi
// =====================================================================
$("#form-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target; $("#errore-login").textContent = "";
  try { io = await api.accedi(f.codice.value, f.password.value); f.reset(); instrada(); }
  catch (err) { $("#errore-login").textContent = err.message; }
});

// Primo accesso (persona appena creata o password reimpostata dal coordinatore):
// password obbligatoria e, se manca, l'email per i cambi turno (va nel foglio Utenti)
const usaCambiTurno = () => DEMO || !!CFG.CAMBI_TURNO_URL;
const motorePrimoAccesso = () => motoreCambiTurno({ demo: DEMO, url: CFG.CAMBI_TURNO_URL, token: () => api.token?.(), profilo: io });

function impostaVistaPassword(primo) {
  $("#form-password").utente.value = io?.codice || ""; // il telefono salva la password insieme al codice
  $("#titolo-password").textContent = primo ? "Primo accesso" : "Cambia la tua password";
  mostra($("#intro-password"), !primo);
  mostra($("#intro-primo-accesso"), primo);
  mostra($("#btn-annulla-password"), !primo);
  const conEmail = primo && usaCambiTurno() && !ospite();
  mostra($("#campo-email-primo"), conEmail);
  mostra($("#nota-email-primo"), conEmail);
  $("#form-password").email.required = conEmail;
}

async function apriPrimoAccesso() {
  mostra($("#btn-password"), false);
  impostaVistaPassword(true);
  $("#errore-password").textContent = "";
  mostra($("#vista-password"), true);
  if (!usaCambiTurno() || ospite()) return;
  // Chi ha gia' l'email nel foglio (es. password reimpostata) non deve riscriverla
  try {
    const me = await motorePrimoAccesso().chiama("io");
    if (me.haEmail) { mostra($("#campo-email-primo"), false); mostra($("#nota-email-primo"), false); $("#form-password").email.required = false; }
  } catch { /* se il cambiturno non risponde si lascia il campo: l'esito si vede al salvataggio */ }
}

$("#form-password").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, err = $("#errore-password"); err.textContent = "";
  if (f.p1.value !== f.p2.value) { err.textContent = "Le due password non coincidono."; return; }
  if (f.p1.value.length < 8) { err.textContent = "Almeno 8 caratteri."; return; }
  if (f.p1.value.trim().toLowerCase() === String(io?.codice || "").toLowerCase()) { err.textContent = "La password non può essere uguale al tuo codice."; return; }
  const primo = !!io?.primo_accesso;
  const email = !$("#campo-email-primo").hidden ? f.email.value.trim() : "";
  if (primo && !$("#campo-email-primo").hidden && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = "Scrivi un indirizzo email valido."; return; }
  if (primo) {
    try { await api.cambiaPassword(f.p1.value); }
    catch (x) { err.textContent = x.message; return; }
    let messaggio = "Password salvata. Benvenuto/a!";
    if (email) {
      try { await motorePrimoAccesso().chiama("impostaEmail", { email }); messaggio += " Email registrata per i cambi turno."; }
      catch (x) { messaggio = `Password salvata, ma l'email non è stata registrata (${x.message}). Avvisa il coordinatore.`; }
    }
    f.reset(); io.primo_accesso = false;
    impostaVistaPassword(false); mostra($("#btn-password"), true);
    await instrada();
    $("#avviso-ok").textContent = messaggio; mostra($("#avviso-ok"), true);
    setTimeout(() => mostra($("#avviso-ok"), false), 6000);
    return;
  }
  try {
    await api.cambiaPassword(f.p1.value); f.reset();
    mostra($("#vista-password"), false); mostra($("#vista-principale"), true);
    $("#avviso-ok").textContent = "Password cambiata."; mostra($("#avviso-ok"), true);
    setTimeout(() => mostra($("#avviso-ok"), false), 4000);
  }
  catch (x) { err.textContent = x.message; }
});

$("#btn-consenso").addEventListener("click", async (e) => {
  const err = $("#errore-consenso"); err.textContent = ""; e.target.disabled = true;
  try { await api.accettaCondizioni(); io.consenso_il = new Date().toISOString(); await instrada(); }
  catch (x) { err.textContent = x.message; }
  finally { e.target.disabled = false; }
});

$("#btn-password").addEventListener("click", () => {
  $("#form-password").utente.value = io?.codice || "";
  mostra($("#vista-principale"), false); mostra($("#vista-password"), true); $("#errore-password").textContent = "";
});
$("#btn-annulla-password").addEventListener("click", () => {
  $("#form-password").reset(); mostra($("#vista-password"), false); mostra($("#vista-principale"), true);
});
$("#btn-esci").addEventListener("click", async () => { await api.esci(); io = null; clearInterval(timerBiblioteca); timerBiblioteca = null; chiudiCambiTurno(); fermaSegnalazioni(); resetForm(); instrada(); });
$("#btn-reset-demo").addEventListener("click", async () => { api.reset?.(); localStorage.removeItem("portfolio-demo-cambiturno-v1"); chiudiCambiTurno(); io = null; instrada(); });
document.querySelectorAll(".schede button").forEach((b) => b.addEventListener("click", () => cambiaScheda(b.dataset.scheda)));
$("#home-contenuto").addEventListener("click", (e) => {
  const t = e.target.closest("[data-vai]");
  if (t) { cambiaScheda(t.dataset.vai); window.scrollTo({ top: 0, behavior: "smooth" }); }
});

const form = $("#form-attestato");
form.corso_id.addEventListener("change", () => { aggiornaCampoAltro(); suggerisciScadenza(); });
form.anno.addEventListener("change", suggerisciScadenza);
$("#btn-annulla").addEventListener("click", resetForm);
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const c = mappaCorsi[form.corso_id.value];
  const dati = {
    corso_id: Number(form.corso_id.value),
    descrizione_altro: c?.e_jolly ? form.descrizione_altro.value.trim() : null,
    anno: Number(form.anno.value),
    ente: form.ente.value.trim() || null,
    data_scadenza: form.data_scadenza.value || null,
    note: form.note.value.trim() || null,
  };
  if (form.id.value) dati.id = Number(form.id.value); else dati.utente_id = io.id;
  try { await api.salvaAttestato(dati); resetForm(); await caricaMiei(); }
  catch (x) { $("#errore-attestato").textContent = x.message; }
});

$("#lista-miei").addEventListener("click", async (e) => {
  const mod = e.target.dataset.modifica, eli = e.target.dataset.elimina, rin = e.target.dataset.rinnova;
  if (mod) modifica(Number(mod));
  if (rin) rinnova(Number(rin));
  if (eli) {
    const a = miei.find((x) => x.id === Number(eli));
    // Conferma in due tempi sul pulsante, senza finestre di dialogo
    if (e.target.dataset.conferma !== "1") { e.target.dataset.conferma = "1"; e.target.textContent = "Confermi?"; return; }
    try { await api.eliminaAttestato(a.id); await caricaMiei(); } catch (x) { $("#errore-attestato").textContent = x.message; }
  }
});

["#f-testo", "#f-corso", "#f-stato", "#f-anno"].forEach((s) => $(s).addEventListener("input", disegnaLista));
$("#btn-export").addEventListener("click", esportaCsv);

// =====================================================================
// Installazione come app (PWA)
// =====================================================================
const CHIAVE_POPUP = "portfolio-popup-installa-visto";
const installata = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
let richiestaInstallazione = null;

// Service worker: controlla gli aggiornamenti a ogni apertura e ricarica una volta quando arriva una versione nuova
if ("serviceWorker" in navigator) {
  const giaControllata = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
    .then((r) => r.update()).catch(() => {});
  let ricaricata = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (giaControllata && !ricaricata) { ricaricata = true; location.reload(); }
  });
  // Quando l'app torna in primo piano (es. riaperta dal telefono) cerca aggiornamenti
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {});
  });
}

// Android/Chrome: permette un pulsante "Installa ora" diretto
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  richiestaInstallazione = e;
  mostra($("#btn-installa-ora"), true);
});
$("#btn-installa-ora").addEventListener("click", async () => {
  if (!richiestaInstallazione) return;
  richiestaInstallazione.prompt();
  await richiestaInstallazione.userChoice;
  richiestaInstallazione = null;
  mostra($("#btn-installa-ora"), false);
  chiudiPopupInstalla();
});
function apriPopupInstalla() { mostra($("#popup-installa"), true); }
function chiudiPopupInstalla() { mostra($("#popup-installa"), false); localStorage.setItem(CHIAVE_POPUP, "1"); }
$("#btn-chiudi-installa").addEventListener("click", chiudiPopupInstalla);
$("#btn-come-installare").addEventListener("click", apriPopupInstalla);
$("#popup-installa").addEventListener("click", (e) => { if (e.target.id === "popup-installa") chiudiPopupInstalla(); });
mostra($("#btn-come-installare"), !installata());
if (!installata() && !localStorage.getItem(CHIAVE_POPUP)) apriPopupInstalla();

avvio();

// =====================================================================
// Biblioteca: documenti e link (gestiscono coordinatore e referenti)
// =====================================================================
let biblioteca = [], consigli = { conteggi: {}, miei: new Set() };
const nConsigli = (v) => Number(consigli.conteggi[v.id] || 0);
const bottoneConsiglio = (v) => {
  if (ospite()) return "";
  const mio = consigli.miei.has(v.id), n = nConsigli(v);
  return `<button class="piccolo consiglio ${mio ? "attivo" : ""}" data-consiglia="${v.id}" aria-pressed="${mio}" title="${mio ? "Togli il tuo consiglio" : "Consiglia ai colleghi"}">${icona("pollice", "👍", 15)} ${mio ? "Consigliato" : "Consiglia"}${n ? ` · ${n}` : ""}</button>`;
};
const ICONA_FILE = (n = "") => /\.pdf$/i.test(n) ? icona("pdf", "📕", 22) : /\.(png|jpe?g|webp)$/i.test(n) ? icona("immagine", "🖼️", 22)
  : /\.(pptx?)$/i.test(n) ? icona("presentazione", "📊", 22) : /\.(xlsx?)$/i.test(n) ? icona("foglio", "📗", 22) : icona("file", "📄", 22);

// Novità: un numerino sulla voce Biblioteca conta i documenti aggiunti da altri dopo l'ultima visita.
// L'ultima visita e' salvata su questo telefono (localStorage) come data del documento piu' recente visto,
// cosi' non conta l'orologio del telefono. Al primo controllo si parte da zero (niente numerino per i 26 iniziali).
let nuoviBiblioteca = 0, segnatiNuovi = new Set(), timerBiblioteca = null;
const chiaveVisto = () => `biblioteca-visto-${io.id}`;
const ultimoDocumento = (voci) => voci.reduce((m, v) => (v.creato_il && v.creato_il > m ? v.creato_il : m), "");
const docNuovi = (voci, visto) => voci.filter((v) => v.creato_il && v.creato_il > visto && v.creato_da !== io.id);

function mostraNuoviBiblioteca(n) {
  const cambiato = n !== nuoviBiblioteca;
  nuoviBiblioteca = n;
  $("#bib-bollino").textContent = n > 9 ? "9+" : String(n || "");
  mostra($("#bib-bollino"), n > 0);
  if (cambiato) aggiornaHome();
}

async function controllaBiblioteca() {
  if (!io || document.hidden || !$("#scheda-biblioteca").hidden) return;
  try {
    const voci = await api.biblioteca();
    const visto = localStorage.getItem(chiaveVisto());
    if (visto === null) { localStorage.setItem(chiaveVisto(), ultimoDocumento(voci)); return mostraNuoviBiblioteca(0); }
    mostraNuoviBiblioteca(docNuovi(voci, visto).length);
  } catch { /* rete assente: si riprova al giro dopo */ }
}

function avviaControlloBiblioteca() {
  clearInterval(timerBiblioteca);
  nuoviBiblioteca = 0; mostra($("#bib-bollino"), false);
  controllaBiblioteca();
  timerBiblioteca = setInterval(controllaBiblioteca, 5 * 60000); // ogni 5 minuti con l'app aperta
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && timerBiblioteca) controllaBiblioteca(); });

async function caricaBiblioteca() {
  const resp = ["referente", "coordinatore"].includes(io.ruolo);
  mostra($("#card-aggiungi-doc"), resp);
  try {
    const [voci, c] = await Promise.all([api.biblioteca(), (ospite() ? Promise.resolve({ conteggi: {}, miei: [] }) : api.consigli()).catch(() => ({ conteggi: {}, miei: [] }))]);
    biblioteca = voci; consigli = { conteggi: c.conteggi || {}, miei: new Set(c.miei || []) };
  }
  catch (x) { $("#lista-biblioteca").innerHTML = `<p class="errore">${esc(x.message)}</p>`; return; }
  // I documenti nuovi restano segnati "Nuovo" finche' si resta nella scheda; il numerino si azzera
  const visto = localStorage.getItem(chiaveVisto());
  if (visto !== null) docNuovi(biblioteca, visto).forEach((v) => segnatiNuovi.add(v.id));
  const recente = ultimoDocumento(biblioteca);
  if (visto === null || recente > visto) localStorage.setItem(chiaveVisto(), recente);
  mostraNuoviBiblioteca(0);
  const categorie = [...new Set(biblioteca.map((v) => v.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (ospite()) $("#ordina-biblioteca").value = "categorie";
  $("#elenco-categorie").innerHTML = categorie.map((c) => `<option value="${esc(c)}">`).join("");
  disegnaBiblioteca();
}

// Le categorie sono sezioni a scomparsa: si vedono tutti i titoli (con il numero di documenti)
// e si apre solo quella che interessa. Con una ricerca in corso si aprono da sole le sezioni con risultati.
const sezioniAperte = new Set();

function disegnaBiblioteca() {
  const resp = ["referente", "coordinatore"].includes(io.ruolo);
  const q = $("#cerca-biblioteca").value.trim().toLowerCase();
  const voci = biblioteca.filter((v) => !q || [v.titolo, v.categoria, v.descrizione, v.nome_file].join(" ").toLowerCase().includes(q));
  if (!voci.length) {
    $("#lista-biblioteca").innerHTML = `<p class="vuoto">${biblioteca.length ? "Nessun risultato." : "La biblioteca è ancora vuota."}</p>`;
    return;
  }
  const perConsigli = $("#ordina-biblioteca").value === "consigli";
  const gruppi = {};
  if (perConsigli) gruppi["Più consigliati"] = [...voci];
  else voci.forEach((v) => (gruppi[v.categoria || "Generale"] ||= []).push(v));
  const ordina = (a, b) => perConsigli ? (nConsigli(b) - nConsigli(a) || a.titolo.localeCompare(b.titolo, "it", { numeric: true }))
                                       : a.titolo.localeCompare(b.titolo, "it", { numeric: true });
  const aperta = (g) => perConsigli || !!q || sezioniAperte.has(g);
  const nomi = Object.keys(gruppi).sort((a, b) => a.localeCompare(b));
  $("#lista-biblioteca").innerHTML = (q && !perConsigli ? `<p class="nota">${voci.length === 1 ? "1 risultato" : voci.length + " risultati"} in ${nomi.length === 1 ? "1 sezione" : nomi.length + " sezioni"}.</p>` : "") + nomi.map((g) => {
    const nuovi = gruppi[g].filter((v) => segnatiNuovi.has(v.id)).length;
    const n = gruppi[g].length;
    return `
    <details class="sezione-biblioteca" data-sezione="${esc(g)}"${aperta(g) ? " open" : ""}>
      <summary class="categoria-biblioteca"><span class="nome-sezione">${esc(g)}</span>
        ${nuovi ? `<span class="badge doc-nuovo">${nuovi === 1 ? "1 nuovo" : nuovi + " nuovi"}</span>` : ""}
        <span class="conta-sezione" title="${n === 1 ? "1 documento" : n + " documenti"}">${n}</span></summary>
    <ul class="voci-biblioteca">${gruppi[g].sort(ordina).map((v) => `
      <li>
        <span class="icona-doc">${v.tipo === "link" ? icona("link", "🔗", 22) : ICONA_FILE(v.nome_file)}</span>
        <div class="testo-doc"><strong>${esc(v.titolo)}</strong>${segnatiNuovi.has(v.id) ? ' <span class="badge doc-nuovo">Nuovo</span>' : ""}
          ${v.descrizione ? `<div class="nota">${esc(v.descrizione)}</div>` : ""}
          <div class="nota">${perConsigli ? esc(v.categoria) + " · " : ""}${v.tipo === "link" ? esc(new URL(v.url).hostname) : esc(v.nome_file || "")}</div></div>
        <div class="azioni-doc">
          <button class="piccolo" data-apri-doc="${v.id}">Apri</button>
          ${bottoneConsiglio(v)}
          ${resp ? `<button class="piccolo pericolo" data-elimina-doc="${v.id}">Elimina</button>` : ""}
        </div>
      </li>`).join("")}</ul>
    </details>`;
  }).join("");
}

// Ricorda quali sezioni l'utente ha aperto (solo senza ricerca e in vista per categoria)
$("#lista-biblioteca").addEventListener("toggle", (e) => {
  const d = e.target;
  if (!d.matches?.(".sezione-biblioteca") || $("#cerca-biblioteca").value.trim() || $("#ordina-biblioteca").value === "consigli") return;
  if (d.open) sezioniAperte.add(d.dataset.sezione); else sezioniAperte.delete(d.dataset.sezione);
}, true);

$("#cerca-biblioteca").addEventListener("input", disegnaBiblioteca);
$("#ordina-biblioteca").addEventListener("change", disegnaBiblioteca);
document.querySelectorAll('#form-biblioteca [name=tipo]').forEach((r) => r.addEventListener("change", () => {
  const link = $("#form-biblioteca").tipo.value === "link";
  mostra($("#campo-link"), link); mostra($("#campo-file"), !link);
}));

$("#form-biblioteca").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, err = $("#errore-biblioteca"); err.textContent = "";
  const v = { titolo: f.titolo.value.trim(), categoria: f.categoria.value.trim() || "Generale",
              descrizione: f.descrizione.value.trim() || null, tipo: f.tipo.value };
  let file = null;
  if (v.tipo === "link") {
    v.url = f.url.value.trim();
    if (!/^https?:\/\//i.test(v.url)) { err.textContent = "Inserisci un indirizzo che inizi con https://"; return; }
  } else {
    file = f.file.files[0];
    if (!file) { err.textContent = "Scegli il file da caricare."; return; }
    if (file.size > 25 * 1024 * 1024) { err.textContent = "Il file supera i 25 MB."; return; }
  }
  const btn = $("#btn-salva-doc"); btn.disabled = true; btn.textContent = "Caricamento...";
  try {
    await api.aggiungiDocumento(v, file);
    f.reset(); mostra($("#campo-link"), false); mostra($("#campo-file"), true);
    await caricaBiblioteca();
  } catch (x) { err.textContent = x.message; }
  finally { btn.disabled = false; btn.textContent = "Aggiungi"; }
});

$("#lista-biblioteca").addEventListener("click", async (e) => {
  const apri = e.target.closest("[data-apri-doc]"), eli = e.target.closest("[data-elimina-doc]"), con = e.target.closest("[data-consiglia]");
  if (con) {
    const id = Number(con.dataset.consiglia), si = !consigli.miei.has(id);
    con.disabled = true;
    try {
      await api.consiglia(id, si);
      if (si) consigli.miei.add(id); else consigli.miei.delete(id);
      consigli.conteggi[id] = Math.max(0, nConsigli({ id }) + (si ? 1 : -1));
      disegnaBiblioteca();
    } catch (x) { con.disabled = false; $("#errore-biblioteca").textContent = x.message; }
    return;
  }
  if (apri) {
    const v = biblioteca.find((x) => x.id === Number(apri.dataset.apriDoc));
    // La finestra si apre subito (i telefoni bloccano quelle aperte dopo un'attesa)
    const w = v.tipo === "link" ? null : window.open("", "_blank");
    try {
      const url = await api.apriDocumento(v);
      if (w) w.location.href = url; else window.open(url, "_blank", "noopener");
    } catch (x) { if (w) w.close(); $("#errore-biblioteca").textContent = x.message; }
  }
  if (eli) {
    if (eli.dataset.conferma !== "1") { eli.dataset.conferma = "1"; eli.textContent = "Confermi?"; return; }
    const v = biblioteca.find((x) => x.id === Number(eli.dataset.eliminaDoc));
    try { await api.eliminaDocumento(v); await caricaBiblioteca(); } catch (x) { $("#errore-biblioteca").textContent = x.message; }
  }
});
