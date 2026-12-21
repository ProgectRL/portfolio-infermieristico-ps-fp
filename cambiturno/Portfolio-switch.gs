// ============================================================
//  PONTE PORTFOLIO -> CAMBI TURNO  (Portfolio.gs) — VERSIONE PER LO SWITCH DEL 21/12
//  Da incollare INSIEME a Code-switch.gs (usa le funzioni interne con "_").
//
//  Da aggiungere come NUOVO FILE nel progetto Apps Script del
//  cambiturno, accanto a Code.gs. Code.gs NON va modificato:
//  la vecchia app continua a funzionare esattamente come prima.
//
//  Cosa fa: riceve le richieste dal portfolio infermieristico
//  (doPost), verifica con Supabase CHI le sta facendo (il
//  "lasciapassare" del login del portfolio) e solo allora usa le
//  funzioni gia' esistenti di Code.gs (stesso foglio, stesse email,
//  stesso trigger delle 08:00).
//
//  Il richiedente e' sempre quello verificato: nessuno puo'
//  fingersi un altro, e le funzioni del coordinatore rispondono
//  solo a chi in Supabase ha ruolo "coordinatore".
// ============================================================

var PF = {
  SUPABASE_URL: 'https://qpljwmlgffubciowynmf.supabase.co',
  SUPABASE_KEY: 'sb_publishable_XttJbCgZKctEfTtyrearBw__0TF9UWE', // chiave pubblica, la stessa del portfolio
  DOMINIO: 'portfolio.local',
  // Periodo di prova: true = solo il coordinatore puo' usare il cambiturno dal portfolio.
  // Quando presenterai la nuova app a tutti, metti false (e "Nuova versione" del deployment).
  SOLO_COORDINATORE: false,
  TURNI: ['D', 'D9', 'V', 'Riposo', 'Ferie'],
  // Segnalazioni e proposte: a chi arriva l'email di avviso (codice del coordinatore nel foglio Utenti).
  // In alternativa scrivi direttamente un indirizzo in EMAIL_SEGNALAZIONI.
  CODICE_COORDINATORE: '1043',
  EMAIL_SEGNALAZIONI: '',
  APP_URL: 'https://progectrl.github.io/portfolio-infermieristico-ps-fp/'
};

var PF_TOKEN_ = '';

function doPost(e) {
  var out;
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var chi = pfVerifica_(req.token);
    PF_TOKEN_ = req.token; // serve per leggere da Supabase a nome di chi chiama (mai salvato)
    out = { ok: true, dati: pfEsegui_(chi, String(req.fn || ''), req.args || {}) };
  } catch (err) {
    out = { ok: false, errore: String(err && err.message ? err.message : err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// ---- Chi sta chiamando? (verifica presso Supabase) ----

function pfVerifica_(token) {
  if (!token) throw new Error('Accesso richiesto: entra nel portfolio.');
  var cache = CacheService.getScriptCache();
  var chiave = 'pf_' + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token));
  var c = cache.get(chiave);
  if (c) return JSON.parse(c);

  var opz = { headers: { apikey: PF.SUPABASE_KEY, Authorization: 'Bearer ' + token }, muteHttpExceptions: true };
  var r = UrlFetchApp.fetch(PF.SUPABASE_URL + '/auth/v1/user', opz);
  if (r.getResponseCode() !== 200) throw new Error('Sessione scaduta: esci dal portfolio e rientra.');
  var utente = JSON.parse(r.getContentText());

  // Ruolo e stato letti dal database del portfolio (fonte unica)
  var rp = UrlFetchApp.fetch(PF.SUPABASE_URL + '/rest/v1/profili?select=codice,ruolo,attivo&id=eq.' + encodeURIComponent(utente.id), opz);
  var prof = rp.getResponseCode() === 200 ? JSON.parse(rp.getContentText())[0] : null;
  if (!prof || prof.attivo === false) throw new Error('Utente non attivo nel portfolio.');

  var codice = String(prof.codice || String(utente.email || '').split('@')[0]).trim();
  var riga = pfRigaUtente_(codice);
  if (!riga) throw new Error('Il tuo codice (' + codice + ') non e\' nell\'elenco del cambiturno. Rivolgiti al coordinatore.');

  var chi = { codice: codice, ruolo: prof.ruolo, nome: riga.nome, email: riga.email, _k: chiave };
  cache.put(chiave, JSON.stringify(chi), 300); // 5 minuti
  return chi;
}

function pfRigaUtente_(codice) {
  var d = getSheet_('Utenti').getDataRange().getValues();
  for (var i = 1; i < d.length; i++) {
    if (String(d[i][1]).trim() === String(codice).trim())
      return { riga: i + 1, nome: String(d[i][0]).trim(), email: String(d[i][3] || '').trim() };
  }
  return null;
}

function pfCoordinatore_(chi) {
  if (chi.ruolo !== 'coordinatore') throw new Error('Funzione riservata al coordinatore.');
}

// ---- Funzioni disponibili per il portfolio ----

function pfEsegui_(chi, fn, a) {
  // "io" e "impostaEmail" servono al primo accesso di ognuno, "segnalazione" avvisa il coordinatore: sempre disponibili
  if (PF.SOLO_COORDINATORE && chi.ruolo !== 'coordinatore' && fn !== 'io' && fn !== 'impostaEmail' && fn !== 'segnalazione')
    throw new Error('Il cambiturno nel portfolio e\' in prova: per ora continua a usare l\'app Cambi Turno.');

  switch (fn) {
    case 'io':
      return { codice: chi.codice, nome: chi.nome, coordinatore: chi.ruolo === 'coordinatore',
               haEmail: !!chi.email, email: pfMaschera_(chi.email), turni: PF.TURNI };

    case 'impostaEmail': {
      var email = String(a.email || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Indirizzo email non valido.');
      var r = pfRigaUtente_(chi.codice);
      if (r.email) throw new Error('Email gia\' impostata: per cambiarla rivolgiti al coordinatore.');
      getSheet_('Utenti').getRange(r.riga, 4).setValue(email);
      chi.email = email;
      CacheService.getScriptCache().put(chi._k, JSON.stringify(chi), 300);
      return { haEmail: true, email: pfMaschera_(email) };
    }

    case 'colleghi': {
      var d = getSheet_('Utenti').getDataRange().getValues(), out = [];
      for (var i = 1; i < d.length; i++) {
        var cod = String(d[i][1]).trim();
        if (!d[i][0] || cod === chi.codice || pfDisattivati_().indexOf(cod) >= 0) continue;
        out.push({ codice: cod, nome: String(d[i][0]).trim(), haEmail: !!String(d[i][3] || '').trim() });
      }
      out.sort(function (x, y) { return x.nome.localeCompare(y.nome); });
      return out;
    }

    case 'mie':
      return getMyRequests_(chi.codice, chi.nome);

    case 'invia': {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(a.dataCambio || ''))) throw new Error('Data del cambio non valida.');
      var min = pfDataMinima_();
      if (a.dataCambio < min) throw new Error('Data non valida: scegli dal ' + min.split('-').reverse().join('/') + ' in poi.');
      if (PF.TURNI.indexOf(a.turnoCeduto) < 0 || PF.TURNI.indexOf(a.turnoAcquisito) < 0) throw new Error('Turno non valido.');
      if (String(a.collegaCodice) === chi.codice) throw new Error('Non puoi chiedere un cambio a te stesso.');
      if (!chi.email) throw new Error('Prima imposta la tua email, cosi\' ricevi le risposte.');
      var col = pfRigaUtente_(a.collegaCodice);
      if (!col) throw new Error('Collega non trovato.');
      var lock = LockService.getScriptLock();
      lock.waitLock(15000);
      try {
        return submitCambioTurno_({
          richiedente: chi.nome, matricola: chi.codice, collega: col.nome,
          dataCambio: a.dataCambio, turnoCeduto: a.turnoCeduto, turnoAcquisito: a.turnoAcquisito,
          note: String(a.note || '').slice(0, 300)
        });
      } finally { lock.releaseLock(); }
    }

    // ---- Solo coordinatore ----
    case 'tutte':
      pfCoordinatore_(chi);
      return getAllRequests_();

    case 'statistiche':
      pfCoordinatore_(chi);
      return { conteggi: getStats_(), avanzate: getAdvancedStats_(), quotaEmail: MailApp.getRemainingDailyQuota() };

    case 'decidi':
      pfCoordinatore_(chi);
      if (a.risposta !== 'approve' && a.risposta !== 'reject') throw new Error('Risposta non valida.');
      return coordinatorRespond_(String(a.id), a.risposta, String(a.motivazione || '').slice(0, 300));

    case 'reinvia':
      pfCoordinatore_(chi);
      return resendPendingEmails_();

    case 'csv':
      pfCoordinatore_(chi);
      return exportCSV_();

    // ---- Gestione personale (solo coordinatore) ----
    // Il coordinatore crea la persona nel portfolio; qui si aggiunge la riga nel foglio Utenti,
    // cosi' lo script sa a chi spedire le email. L'email la scrive la persona al primo accesso.
    case 'personale': {
      pfCoordinatore_(chi);
      var dp = getSheet_('Utenti').getDataRange().getValues(), dis = pfDisattivati_(), lista = [];
      for (var k = 1; k < dp.length; k++) {
        var c = String(dp[k][1]).trim();
        if (!c) continue;
        lista.push({ codice: c, nome: String(dp[k][0]).trim(), email: String(dp[k][3] || '').trim(), disattivato: dis.indexOf(c) >= 0 });
      }
      return lista;
    }

    case 'aggiungiPersona': {
      pfCoordinatore_(chi);
      var cod = String(a.codice || '').trim();
      var nome = (String(a.cognome || '').trim() + ' ' + String(a.nome || '').trim()).trim().toUpperCase();
      if (!/^[A-Za-z0-9]{1,20}$/.test(cod)) throw new Error('Codice non valido.');
      if (!nome) throw new Error('Cognome e nome sono obbligatori.');
      var lk = LockService.getScriptLock();
      lk.waitLock(15000);
      try {
        pfImpostaDisattivato_(cod, false);
        var esiste = pfRigaUtente_(cod);
        if (esiste) return { giaPresente: true, nome: esiste.nome };
        // Colonne: Nome, Codice, PIN (della vecchia app: casuale, non serve piu'), Email, Ruolo
        var pin = String(Math.floor(100000 + Math.random() * 900000));
        getSheet_('Utenti').appendRow([nome, cod, pin, '', 'operatore']);
        return { giaPresente: false, nome: nome };
      } finally { lk.releaseLock(); }
    }

    case 'impostaEmailDi': {
      pfCoordinatore_(chi);
      var em = String(a.email || '').trim();
      if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) throw new Error('Indirizzo email non valido.');
      var rr = pfRigaUtente_(a.codice);
      if (!rr) throw new Error('Codice ' + a.codice + ' non presente nel foglio Utenti.');
      getSheet_('Utenti').getRange(rr.riga, 4).setValue(em);
      return { email: em };
    }

    case 'disattiva':
      pfCoordinatore_(chi);
      if (String(a.codice) === chi.codice) throw new Error('Non puoi disattivare te stesso.');
      pfImpostaDisattivato_(String(a.codice || '').trim(), a.si !== false);
      return { ok: true };

    // ---- Segnalazioni e proposte: email di avviso al coordinatore ----
    // Il testo NON arriva dall'app: lo script lo legge da Supabase con il lasciapassare di chi scrive,
    // quindi ognuno puo' far partire l'avviso solo per una propria conversazione.
    case 'segnalazione':
      return pfAvvisaSegnalazione_(chi, Number(a.id));

    default:
      throw new Error('Funzione non disponibile: ' + fn);
  }
}

function pfAvvisaSegnalazione_(chi, id) {
  if (!id) throw new Error('Conversazione non indicata.');
  var opz = { method: 'post', contentType: 'application/json', payload: '{}', muteHttpExceptions: true,
              headers: { apikey: PF.SUPABASE_KEY, Authorization: 'Bearer ' + PF_TOKEN_ } };
  var r = UrlFetchApp.fetch(PF.SUPABASE_URL + '/rest/v1/rpc/seg_elenco', opz);
  if (r.getResponseCode() !== 200) throw new Error('Segnalazioni non raggiungibili.');
  var c = JSON.parse(r.getContentText()).filter(function (x) { return x.id === id && x.mia; })[0];
  if (!c) return { inviata: false }; // non e' sua: e' il coordinatore che risponde, nessun avviso

  // Al massimo un'email ogni 10 minuti per la stessa conversazione (piu' messaggi di fila = un avviso)
  var cache = CacheService.getScriptCache(), k = 'pf_seg_' + id;
  if (cache.get(k)) return { inviata: false, giaAvvisato: true };

  var dest = PF.EMAIL_SEGNALAZIONI || (pfRigaUtente_(PF.CODICE_COORDINATORE) || {}).email;
  if (!dest) throw new Error('Manca l\'email del coordinatore nel foglio Utenti.');
  var tipo = c.tipo === 'proposta' ? 'Proposta' : 'Segnalazione';
  var nuova = c.n_messaggi <= 1;
  var chiE = (c.persona.cognome + ' ' + c.persona.nome + ' (' + c.persona.codice + ')');
  var esc = function (t) { return String(t || '').replace(/[&<>"]/g, function (x) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]; }); };
  MailApp.sendEmail({
    to: dest,
    subject: (nuova ? 'Nuova ' : 'Nuovo messaggio - ') + tipo.toLowerCase() + ': ' + c.oggetto,
    body: chiE + ' ha scritto nel portfolio.\n\n' + tipo + ': ' + c.oggetto + '\n\n' + c.ultimo +
          '\n\nRispondi dall\'app, scheda Segnalazioni: ' + PF.APP_URL,
    htmlBody: '<p><b>' + esc(chiE) + '</b> ha scritto nel portfolio.</p>' +
              '<p><b>' + tipo + ':</b> ' + esc(c.oggetto) + '</p>' +
              '<blockquote style="border-left:3px solid #1f4e79;margin:0;padding:4px 12px;color:#333">' + esc(c.ultimo) + '</blockquote>' +
              '<p><a href="' + PF.APP_URL + '">Apri il portfolio</a> e rispondi dalla scheda <b>Segnalazioni</b>.</p>',
    name: 'Portfolio infermieristico'
  });
  cache.put(k, '1', 600);
  return { inviata: true };
}

// Stessa regola della vecchia app: data minima = martedi' successivo al prossimo mercoledi'
// (se oggi e' mercoledi', si conta quello della settimana dopo). Calcolata sull'ora italiana.
function pfDataMinima_() {
  var p = Utilities.formatDate(new Date(), 'Europe/Rome', 'yyyy-MM-dd').split('-');
  var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  var alMercoledi = (3 - d.getUTCDay() + 7) % 7;
  if (alMercoledi === 0) alMercoledi = 7;
  d.setUTCDate(d.getUTCDate() + alMercoledi + 6);
  return d.toISOString().slice(0, 10);
}

// Chi ha lasciato il reparto: resta nel foglio (le vecchie richieste lo citano per nome),
// ma non compare piu' tra i colleghi. Elenco dei codici nelle proprieta' dello script.
function pfDisattivati_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('PF_DISATTIVATI') || '[]'); }
  catch (e) { return []; }
}

function pfImpostaDisattivato_(codice, si) {
  var l = pfDisattivati_().filter(function (c) { return c !== codice; });
  if (si) l.push(codice);
  PropertiesService.getScriptProperties().setProperty('PF_DISATTIVATI', JSON.stringify(l));
}

function pfMaschera_(email) {
  if (!email || email.indexOf('@') < 0) return '';
  var p = email.split('@'), u = p[0];
  return (u.length > 2 ? u[0] + '***' + u[u.length - 1] : u[0] + '*') + '@' + p[1];
}

// Eseguila UNA volta dall'editor (menu in alto: scegli "pfAutorizza" e premi Esegui):
// serve solo a concedere allo script il permesso di contattare Supabase.
function pfAutorizza() {
  var r = UrlFetchApp.fetch(PF.SUPABASE_URL + '/auth/v1/health', { headers: { apikey: PF.SUPABASE_KEY }, muteHttpExceptions: true });
  Logger.log('Collegamento a Supabase: risposta ' + r.getResponseCode() + ' (200 = tutto ok)');
}
