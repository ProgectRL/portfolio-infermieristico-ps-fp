// ============================================================
//  GESTIONE CAMBI TURNO — Google Apps Script (Code.gs)
//  v3.0 — SWITCH AL PORTFOLIO (da incollare il 21/12 al posto del vecchio Code.gs)
//
//  - L'interfaccia e' solo nel portfolio: aprendo l'indirizzo della web app
//    si viene mandati al portfolio.
//  - Restano attivi: link Accorda/Rifiuta nelle email (anche quelli gia'
//    inviati), promemoria 48h e scadenza 72h (trigger delle 08:00), e tutto
//    cio' che il portfolio fa tramite Portfolio.gs.
//  - Chiusi: il vecchio router ?api=..., l'export ?export=csv senza login,
//    login/PIN, e tutte le funzioni chiamabili dall'esterno. Le funzioni
//    interne finiscono con "_" (Apps Script non le lascia chiamare da fuori).
//
//  Va incollato INSIEME al nuovo Portfolio.gs (che usa questi nomi con "_").
//  Index.html si puo' lasciare: non viene piu' servito.
// ============================================================

// ---- STRUTTURA FOGLIO CambiTurno (invariata) ----
// Col 1 ID · 2 Data registrazione · 3 Richiedente · 4 Codice · 5 Collega
// 6 Data cambio · 7 Turno ceduto · 8 Turno acquisito · 9 Note · 10 Stato
// 11 Token · 12 Data risposta · 13 Reminder (SI) · 14 Email inviata (SI/NO)
// 15 Note coordinatore

var URL_PORTFOLIO = 'https://progectrl.github.io/portfolio-infermieristico-ps-fp/';

function doGet(e) {
  // Link delle email (Accorda / Rifiuta): restano validi
  if (e && e.parameter && e.parameter.action) {
    if (e.parameter.format === 'json') return handleEmailActionJson_(e);
    return handleEmailAction_(e);
  }
  // Tutto il resto (pagina principale, ?api=, ?export=) -> portfolio
  if (e && e.parameter && (e.parameter.api || e.parameter.format === 'json')) {
    return ContentService.createTextOutput(JSON.stringify({ error: 'Il cambiturno ora si usa dal portfolio: ' + URL_PORTFOLIO }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  return HtmlService.createHtmlOutput(
    '<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<style>body{font-family:Arial,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;background:#F0F4F3;margin:0;padding:1rem}'
    + '.c{background:#fff;border-radius:16px;padding:2rem;max-width:420px;text-align:center;box-shadow:0 8px 32px rgba(0,0,0,.1)}'
    + 'a{display:inline-block;margin-top:1rem;padding:12px 28px;background:#1f4e79;color:#fff;border-radius:8px;text-decoration:none;font-weight:bold}</style></head>'
    + '<body><div class="c"><h2>I cambi turno si sono spostati</h2>'
    + '<p>Da ora si chiedono e si seguono dal <b>Portfolio infermieristico</b>, nella scheda <b>Cambi turno</b>, con il tuo codice e la password del portfolio.</p>'
    + '<a href="' + URL_PORTFOLIO + '" target="_top">Apri il portfolio</a></div>'
    + '<script>setTimeout(function(){try{window.top.location.href="' + URL_PORTFOLIO + '"}catch(e){}},2500)</script>'
    + '</body></html>')
    .setTitle('Cambi Turno')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
}

// ---- GESTIONE EMAIL ACTION (link approvazione/rifiuto da email) ----

function handleEmailActionJson_(e) {
  var action = e.parameter.action, token = e.parameter.token, id = e.parameter.id;
  var sheet = getSheet_('CambiTurno'), data = sheet.getDataRange().getValues();
  var title, message, color;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id) && String(data[i][10]) === String(token)) {
      if (data[i][9] !== 'In attesa') {
        title = 'Già gestita'; message = 'Stato attuale: ' + data[i][9]; color = '#D4A853'; break;
      }
      var ns = action === 'approve' ? 'Accordato con collega' : 'Rifiutato dal collega';
      sheet.getRange(i + 1, 10).setValue(ns);
      sheet.getRange(i + 1, 12).setValue(new Date().toLocaleString('it-IT', { timeZone: 'Europe/Rome' }));
      sendResponseEmail_(data[i], ns);
      var em = ns === 'Accordato con collega' ? '✅' : '❌';
      var lb = ns === 'Accordato con collega' ? 'accordato' : 'rifiutato';
      title = em + ' ' + ns;
      message = 'Hai ' + lb + ' il cambio turno di ' + data[i][2] + ' per il ' + formatDateValue_(data[i][5]) + '.';
      color = ns === 'Accordato con collega' ? '#1A6B5A' : '#C0392B';
      break;
    }
  }
  if (!title) { title = 'Errore'; message = 'Richiesta non trovata o link non valido.'; color = '#C0392B'; }
  return ContentService.createTextOutput(JSON.stringify({ title: title, message: message, color: color }))
    .setMimeType(ContentService.MimeType.JSON);
}

function handleEmailAction_(e) {
  var action = e.parameter.action, token = e.parameter.token, id = e.parameter.id;
  var sheet = getSheet_('CambiTurno'), data = sheet.getDataRange().getValues(), resultHtml = '';
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id) && String(data[i][10]) === String(token)) {
      if (data[i][9] !== 'In attesa') { resultHtml = buildResponsePage_('Già gestita', 'Stato attuale: ' + data[i][9], '#D4A853'); break; }
      var ns = action === 'approve' ? 'Accordato con collega' : 'Rifiutato dal collega';
      sheet.getRange(i + 1, 10).setValue(ns);
      sheet.getRange(i + 1, 12).setValue(new Date().toLocaleString('it-IT', { timeZone: 'Europe/Rome' }));
      sendResponseEmail_(data[i], ns);
      var em = ns === 'Accordato con collega' ? '✅' : '❌';
      var lb = ns === 'Accordato con collega' ? 'accordato' : 'rifiutato';
      resultHtml = buildResponsePage_(em + ' ' + ns,
        'Hai ' + lb + ' il cambio turno di <strong>' + data[i][2] + '</strong> per il <strong>' + formatDateValue_(data[i][5]) + '</strong>.',
        ns === 'Accordato con collega' ? '#1A6B5A' : '#C0392B');
      break;
    }
  }
  if (!resultHtml) resultHtml = buildResponsePage_('Errore', 'Richiesta non trovata o link non valido.', '#C0392B');
  return HtmlService.createHtmlOutput(resultHtml).setTitle('Cambio Turno').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function buildResponsePage_(title, message, color) {
  return '<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;600;700&display=swap" rel="stylesheet">'
    + '<style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:"DM Sans",sans-serif;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F0F4F3;padding:1rem;}'
    + '.card{background:white;border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,0.1);overflow:hidden;max-width:420px;width:100%;text-align:center;}'
    + '.card-header{background:' + color + ';padding:2rem;color:white;}.card-header h1{font-size:1.5rem;}'
    + '.card-body{padding:2rem;}.card-body p{color:#1E2D2B;font-size:1rem;line-height:1.6;}'
    + '</style></head><body><div class="card"><div class="card-header"><h1>' + title + '</h1></div>'
    + '<div class="card-body"><p>' + message + '</p><p style="margin-top:1rem;color:#6B8580;font-size:0.85rem;">Puoi chiudere questa pagina.</p></div></div></body></html>';
}

// ---- GESTIONE FOGLI ----

function getSheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  return sheet;
}

function getEmailByName_(nome) {
  var utenti = getSheet_('Utenti').getDataRange().getValues();
  for (var i = 1; i < utenti.length; i++) {
    if (String(utenti[i][0]).trim() === String(nome).trim()) return utenti[i][3] || '';
  }
  return '';
}

// ---- CAMBIO TURNO ----

function submitCambioTurno_(entry) {
  var utenti = getSheet_('Utenti').getDataRange().getValues();
  var collegaEmail = '', collegaTrovato = false;
  for (var i = 1; i < utenti.length; i++) {
    if (String(utenti[i][0]).trim() === String(entry.collega).trim()) {
      collegaTrovato = true; collegaEmail = utenti[i][3] || ''; break;
    }
  }
  if (!collegaTrovato) return { status: 'error', message: 'Collega non trovato nel sistema.' };
  if (!collegaEmail || String(collegaEmail).trim() === '')
    return { status: 'error', message: entry.collega + ' non si è ancora registrato/a nell\'app. Chiedigli di effettuare il primo accesso.' };
  var sheet = getSheet_('CambiTurno'), id = 'CT-' + new Date().getTime(), token = Utilities.getUuid();
  sheet.appendRow([id, new Date().toLocaleString('it-IT', { timeZone: 'Europe/Rome' }),
    entry.richiedente, entry.matricola, entry.collega, entry.dataCambio,
    entry.turnoCeduto, entry.turnoAcquisito, entry.note || '', 'In attesa', token, '', '', '']);
  var emailSent = sendRequestEmail_(entry, id, token, collegaEmail);
  var lastRow = sheet.getLastRow();
  sheet.getRange(lastRow, 14).setValue(emailSent ? 'SI' : 'NO');
  return { status: 'ok', id: id, emailSent: emailSent };
}

function rigaRichiesta_(r) {
  return {
    id: r[0], timestamp: r[1], richiedente: r[2], matricola: r[3],
    collega: r[4], dataCambio: formatDateValue_(r[5]), turnoCeduto: r[6],
    turnoAcquisito: r[7], note: r[8], stato: r[9], dataRisposta: r[11] || '',
    noteCoordinatore: r[14] || '', emailInviata: r[13] || '', reminder: r[12] || ''
  };
}

function getMyRequests_(matricola, nome) {
  var data = getSheet_('CambiTurno').getDataRange().getValues();
  var inviate = [], ricevute = [];
  for (var i = 1; i < data.length; i++) {
    var row = rigaRichiesta_(data[i]);
    if (String(data[i][3]).trim() === String(matricola).trim()) inviate.push(row);
    if (String(data[i][4]).trim() === String(nome).trim()) ricevute.push(row);
  }
  return { inviate: inviate, ricevute: ricevute };
}

// ---- EMAIL ----

var REDIRECT_EMAIL_ = 'https://progectrl.github.io/cambi-turno/';

function pulsantiEmail_(id, token) {
  var approveUrl = REDIRECT_EMAIL_ + '?action=approve&token=' + token + '&id=' + id;
  var rejectUrl  = REDIRECT_EMAIL_ + '?action=reject&token=' + token + '&id=' + id;
  return '<div style="text-align:center;margin-top:20px;">'
    + '<a href="' + approveUrl + '" style="display:inline-block;padding:12px 32px;background:#1A6B5A;color:white;text-decoration:none;border-radius:8px;font-weight:bold;margin:0 8px;">✓ Accorda</a>'
    + '<a href="' + rejectUrl  + '" style="display:inline-block;padding:12px 32px;background:#C0392B;color:white;text-decoration:none;border-radius:8px;font-weight:bold;margin:0 8px;">✗ Rifiuta</a>'
    + '</div>';
}

function sendRequestEmail_(entry, id, token, collegaEmail) {
  if (!collegaEmail) { Logger.log('sendRequestEmail: email collega mancante per ' + entry.collega); return false; }
  var quota = MailApp.getRemainingDailyQuota();
  if (quota < 1) { Logger.log('QUOTA ESAURITA — email NON inviata per richiesta ' + id); return false; }
  var body = buildEmailShell_('#1A6B5A', '🔄 Richiesta Cambio Turno',
    '<p style="color:#1E2D2B;font-size:15px;"><strong>' + entry.richiedente + '</strong> ti chiede un cambio turno:</p>'
    + buildTable_([
        ['📅 Data', formatDateValue_(entry.dataCambio)],
        ['🔴 Cede turno', entry.turnoCeduto],
        ['🟢 Acquisisce', entry.turnoAcquisito],
        entry.note ? ['📝 Note', entry.note] : null
      ])
    + pulsantiEmail_(id, token)
    + '<p style="color:#6B8580;font-size:12px;margin-top:20px;text-align:center;">La tua risposta sarà comunicata immediatamente al collega</p>'
  );
  try {
    MailApp.sendEmail({ to: collegaEmail, subject: '🔄 Richiesta cambio turno da ' + entry.richiedente, htmlBody: body });
    return true;
  } catch (err) {
    Logger.log('ERRORE invio email richiesta ' + id + ' a ' + collegaEmail + ': ' + err);
    return false;
  }
}

function sendResponseEmail_(rowData, newStatus) {
  var richEmail = getEmailByName_(rowData[2]);
  if (!richEmail || String(richEmail).trim() === '') return;
  if (MailApp.getRemainingDailyQuota() < 1) { Logger.log('QUOTA ESAURITA — email risposta NON inviata per ' + rowData[0]); return; }
  var isOk = newStatus === 'Accordato con collega';
  var emoji = isOk ? '✅' : '❌', color = isOk ? '#1A6B5A' : '#C0392B', label = isOk ? 'accordato' : 'rifiutato';
  var body = buildEmailShell_(color, emoji + ' Cambio Turno — ' + newStatus,
    '<p style="font-size:15px;"><strong>' + rowData[4] + '</strong> ha <strong>' + label + '</strong>'
    + ' la tua richiesta per il <strong>' + formatDateValue_(rowData[5]) + '</strong>.</p>'
    + buildTable_([['Turno ceduto', rowData[6]], ['Turno acquisito', rowData[7]]])
    + (isOk ? '<p style="margin-top:12px;color:#1A6B5A;font-size:13px;text-align:center;">✅ In attesa di approvazione del coordinatore</p>' : '')
  );
  try { MailApp.sendEmail({ to: richEmail, subject: emoji + ' Cambio turno ' + label + ' — ' + rowData[2] + ' / ' + rowData[4], htmlBody: body }); }
  catch (err) { Logger.log('Errore email risposta: ' + err); }
}

function sendReminderEmail_(rowData, id, token) {
  var collegaEmail = getEmailByName_(rowData[4]);
  if (!collegaEmail) return;
  if (MailApp.getRemainingDailyQuota() < 1) { Logger.log('QUOTA ESAURITA — reminder NON inviato per ' + id); return; }
  var body = buildEmailShell_('#D4A853', '⏰ Promemoria Cambio Turno',
    '<p style="font-size:15px;color:#1E2D2B;">Hai ricevuto 2 giorni fa una richiesta di cambio turno da <strong>' + rowData[2] + '</strong> che attende ancora la tua risposta.</p>'
    + buildTable_([
        ['📅 Data', formatDateValue_(rowData[5])],
        ['🔴 Cede turno', rowData[6]],
        ['🟢 Acquisisce', rowData[7]]
      ])
    + pulsantiEmail_(id, token)
    + '<p style="color:#6B8580;font-size:12px;margin-top:16px;text-align:center;">⚠️ Se non rispondi entro domani la richiesta scadrà automaticamente.</p>'
  );
  try { MailApp.sendEmail({ to: collegaEmail, subject: '⏰ Promemoria: richiesta cambio turno da ' + rowData[2], htmlBody: body }); }
  catch (err) { Logger.log('Errore email reminder: ' + err); }
}

function sendExpiryEmail_(rowData) {
  var recipients = [getEmailByName_(rowData[2]), getEmailByName_(rowData[4])].filter(function (e) { return e && String(e).trim() !== ''; });
  if (!recipients.length) return;
  if (MailApp.getRemainingDailyQuota() < 1) { Logger.log('QUOTA ESAURITA — email scadenza NON inviata per ' + rowData[0]); return; }
  var body = buildEmailShell_('#95A5A6', '⌛ Richiesta Scaduta',
    '<p style="font-size:15px;color:#1E2D2B;">La richiesta di cambio turno tra <strong>' + rowData[2] + '</strong> e <strong>' + rowData[4] + '</strong>'
    + ' è scaduta automaticamente dopo 3 giorni senza risposta dal collega.</p>'
    + buildTable_([
        ['📅 Data', formatDateValue_(rowData[5])],
        ['🔴 Turno ceduto', rowData[6]],
        ['🟢 Turno acq.', rowData[7]]
      ])
    + '<p style="color:#6B8580;font-size:13px;margin-top:12px;text-align:center;">È possibile effettuare una nuova richiesta dal portfolio, se necessario.</p>'
  );
  try { MailApp.sendEmail({ to: recipients.join(','), subject: '⌛ Richiesta cambio turno scaduta — ' + rowData[2] + ' / ' + rowData[4], htmlBody: body }); }
  catch (err) { Logger.log('Errore email scadenza: ' + err); }
}

// ---- TRIGGER GIORNALIERO: reminder 48h + scadenza 3gg ----
// (resta pubblica: il trigger delle 08:00 la chiama per nome)

function checkPendingRequests() {
  var sheet = getSheet_('CambiTurno');
  var data = sheet.getDataRange().getValues();
  var now = new Date();
  for (var i = 1; i < data.length; i++) {
    if (data[i][9] !== 'In attesa') continue;
    var raw = data[i][1], regDate = null;
    if (raw instanceof Date) regDate = raw;
    else {
      var match = String(raw).match(/(\d{2})\/(\d{2})\/(\d{4})/);
      if (match) regDate = new Date(parseInt(match[3], 10), parseInt(match[2], 10) - 1, parseInt(match[1], 10));
    }
    if (!regDate) continue;
    var diffHours = (now - regDate) / (1000 * 60 * 60);
    var reminderSent = String(data[i][12] || '').trim().toUpperCase() === 'SI';
    var id = data[i][0], token = data[i][10];
    if (diffHours >= 72) {
      sheet.getRange(i + 1, 10).setValue('Scaduta');
      sheet.getRange(i + 1, 12).setValue(new Date().toLocaleString('it-IT', { timeZone: 'Europe/Rome' }));
      sendExpiryEmail_(data[i]);
      continue;
    }
    if (diffHours >= 48 && !reminderSent) {
      sendReminderEmail_(data[i], id, token);
      sheet.getRange(i + 1, 13).setValue('SI');
    }
  }
}

// Da eseguire dall'editor SOLO se il trigger delle 08:00 sparisse.
function setupDailyTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'checkPendingRequests') ScriptApp.deleteTrigger(triggers[i]);
  }
  ScriptApp.newTrigger('checkPendingRequests').timeBased().everyDays(1).atHour(8).create();
  return 'Trigger giornaliero attivato: checkPendingRequests ogni giorno alle 08:00';
}

// ---- COORDINATORE (chiamate solo da Portfolio.gs, dopo la verifica del ruolo) ----

function getAllRequests_() {
  var data = getSheet_('CambiTurno').getDataRange().getValues(), rows = [];
  for (var i = 1; i < data.length; i++) rows.push(rigaRichiesta_(data[i]));
  return rows;
}

function coordinatorRespond_(requestId, response, motivazione) {
  var sheet = getSheet_('CambiTurno'), data = sheet.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(requestId)) {
      var cs = data[i][9];
      if (response === 'approve' && cs !== 'Accordato con collega')
        return { status: 'error', message: 'Puoi approvare solo richieste accordate con il collega. Stato attuale: ' + cs };
      if (cs === 'Approvato dal coordinatore' || cs === 'Rifiutato dal coordinatore')
        return { status: 'error', message: 'Già gestita dal coordinatore.' };
      var ns = response === 'approve' ? 'Approvato dal coordinatore' : 'Rifiutato dal coordinatore';
      sheet.getRange(i + 1, 10).setValue(ns);
      sheet.getRange(i + 1, 12).setValue(new Date().toLocaleString('it-IT', { timeZone: 'Europe/Rome' }));
      if (motivazione && motivazione.trim() !== '') sheet.getRange(i + 1, 15).setValue(motivazione.trim());
      sendCoordinatorEmail_(data[i], ns, motivazione);
      return { status: 'ok', newStatus: ns };
    }
  }
  return { status: 'error', message: 'Richiesta non trovata' };
}

function sendCoordinatorEmail_(rowData, newStatus, motivazione) {
  var recipients = [getEmailByName_(rowData[2]), getEmailByName_(rowData[4])].filter(function (e) { return e && String(e).trim() !== ''; });
  if (!recipients.length) return;
  if (MailApp.getRemainingDailyQuota() < 1) { Logger.log('QUOTA ESAURITA — email coordinatore NON inviata per ' + rowData[0]); return; }
  var ok = newStatus === 'Approvato dal coordinatore';
  var em = ok ? '✅' : '❌', col = ok ? '#1A6B5A' : '#C0392B', lb = ok ? 'APPROVATO' : 'RIFIUTATO';
  var motRow = motivazione && motivazione.trim() !== '' ? ['📝 Nota coordinatore', motivazione] : null;
  var body = buildEmailShell_(col, em + ' ' + lb + ' dal Coordinatore',
    '<p style="font-size:15px;">Cambio turno tra <strong>' + rowData[2] + '</strong> e <strong>' + rowData[4] + '</strong> ' + lb.toLowerCase() + ' dal coordinatore.</p>'
    + buildTable_([
        ['📅 Data', formatDateValue_(rowData[5])],
        ['Turno ceduto', rowData[6]],
        ['Turno acquisito', rowData[7]],
        motRow
      ])
  );
  try { MailApp.sendEmail({ to: recipients.join(','), subject: em + ' Cambio turno ' + lb + ' dal coordinatore', htmlBody: body }); }
  catch (err) { Logger.log('Errore email coord: ' + err); }
}

// ---- STATISTICHE ----

function getStats_() {
  var data = getSheet_('CambiTurno').getDataRange().getValues();
  var s = { totali: 0, inAttesa: 0, accordati: 0, approvati: 0, rifiutatiCollega: 0, rifiutatiCoordinatore: 0, scadute: 0 };
  for (var i = 1; i < data.length; i++) {
    s.totali++; var st = data[i][9];
    if (st === 'In attesa') s.inAttesa++;
    else if (st === 'Accordato con collega') s.accordati++;
    else if (st === 'Approvato dal coordinatore') s.approvati++;
    else if (st === 'Rifiutato dal collega') s.rifiutatiCollega++;
    else if (st === 'Rifiutato dal coordinatore') s.rifiutatiCoordinatore++;
    else if (st === 'Scaduta') s.scadute++;
  }
  return s;
}

function getAdvancedStats_() {
  var data = getSheet_('CambiTurno').getDataRange().getValues();
  var opCount = {}, turniCed = {}, turniAcq = {}, perMese = {};
  for (var i = 1; i < data.length; i++) {
    var stato = data[i][9], rich = data[i][2], coll = data[i][4], tc = data[i][6], ta = data[i][7], dc = data[i][5];
    var mk = '';
    if (dc instanceof Date) mk = ('0' + (dc.getMonth() + 1)).slice(-2) + '/' + dc.getFullYear();
    else {
      var ds = String(dc);
      if (/^\d{4}-\d{2}-\d{2}/.test(ds)) mk = ds.substring(5, 7) + '/' + ds.substring(0, 4);
      else if (/^\d{2}\/\d{2}\/\d{4}/.test(ds)) mk = ds.substring(3, 5) + '/' + ds.substring(6, 10);
    }
    if (mk) perMese[mk] = (perMese[mk] || 0) + 1;
    if (stato === 'Approvato dal coordinatore') {
      opCount[rich] = (opCount[rich] || 0) + 1; opCount[coll] = (opCount[coll] || 0) + 1;
      turniCed[tc] = (turniCed[tc] || 0) + 1; turniAcq[ta] = (turniAcq[ta] || 0) + 1;
    }
  }
  var topOp = []; for (var n in opCount) topOp.push({ nome: n, cambi: opCount[n] });
  topOp.sort(function (a, b) { return b.cambi - a.cambi; }); topOp = topOp.slice(0, 10);
  var tStats = [], allT = {}, t;
  for (t in turniCed) allT[t] = 1;
  for (t in turniAcq) allT[t] = 1;
  for (t in allT) tStats.push({ turno: t, ceduti: turniCed[t] || 0, acquisiti: turniAcq[t] || 0 });
  tStats.sort(function (a, b) { return (b.ceduti + b.acquisiti) - (a.ceduti + a.acquisiti); });
  var mStats = []; for (var m in perMese) mStats.push({ mese: m, totale: perMese[m] });
  mStats.sort(function (a, b) { return a.mese.localeCompare(b.mese); });
  return { topOperatori: topOp, turniStats: tStats, mesiStats: mStats };
}

// ---- CSV (solo testo: lo scarica il portfolio dopo la verifica del ruolo) ----

function exportCSV_() {
  var data = getSheet_('CambiTurno').getDataRange().getValues();
  var csv = 'ID,Data Registrazione,Richiedente,Codice,Collega,Data Cambio,Turno Ceduto,Turno Acquisito,Note,Stato,Data Risposta\n';
  for (var i = 1; i < data.length; i++) {
    var row = [data[i][0], data[i][1], data[i][2], data[i][3], data[i][4], formatDateValue_(data[i][5]),
      data[i][6], data[i][7], String(data[i][8] || '').replace(/,/g, ';').replace(/\n/g, ' '), data[i][9], data[i][11] || ''];
    csv += row.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(',') + '\n';
  }
  return csv;
}

// ---- REINVIO EMAIL NON PARTITE ----

function resendPendingEmails_() {
  var sheet = getSheet_('CambiTurno'), data = sheet.getDataRange().getValues();
  if (MailApp.getRemainingDailyQuota() < 1) return { status: 'error', message: 'Quota email esaurita (0 disponibili).' };
  var sent = 0, failed = 0, skipped = 0;
  for (var i = 1; i < data.length; i++) {
    if (data[i][9] !== 'In attesa') continue;
    if (String(data[i][13] || '').trim().toUpperCase() === 'SI') continue;
    var collegaEmail = getEmailByName_(data[i][4]);
    if (!collegaEmail || String(collegaEmail).trim() === '') { skipped++; continue; }
    var entry = { richiedente: data[i][2], collega: data[i][4], dataCambio: data[i][5],
      turnoCeduto: data[i][6], turnoAcquisito: data[i][7], note: data[i][8] || '' };
    if (sendRequestEmail_(entry, data[i][0], data[i][10], collegaEmail)) { sheet.getRange(i + 1, 14).setValue('SI'); sent++; }
    else failed++;
    if (MailApp.getRemainingDailyQuota() < 1) break;
  }
  var msg = 'Reinvio completato: ' + sent + ' inviate';
  if (failed > 0) msg += ', ' + failed + ' fallite';
  if (skipped > 0) msg += ', ' + skipped + ' senza email';
  return { status: 'ok', sent: sent, failed: failed, skipped: skipped, message: msg };
}

// ---- UTILITÀ ----

function buildEmailShell_(headerColor, title, bodyContent) {
  return '<div style="font-family:Arial,sans-serif;max-width:500px;margin:0 auto;">'
    + '<div style="background:' + headerColor + ';padding:24px;border-radius:12px 12px 0 0;text-align:center;">'
    + '<h2 style="color:white;margin:0;">' + title + '</h2></div>'
    + '<div style="padding:24px;border:1px solid #D1DDD9;border-top:none;border-radius:0 0 12px 12px;">'
    + bodyContent + '</div></div>';
}

function buildTable_(rows) {
  var html = '<table style="width:100%;border-collapse:collapse;margin:16px 0;">', alt = false;
  rows.forEach(function (r) {
    if (!r) return;
    var bg = alt ? ' style="background:#F0F4F3;"' : '';
    html += '<tr' + bg + '><td style="padding:8px;color:#6B8580;font-size:13px;">' + r[0] + '</td>'
          + '<td style="padding:8px;font-weight:600;">' + r[1] + '</td></tr>';
    alt = !alt;
  });
  return html + '</table>';
}

function formatDateValue_(val) {
  if (!val) return '';
  if (val instanceof Date) return ('0' + val.getDate()).slice(-2) + '/' + ('0' + (val.getMonth() + 1)).slice(-2) + '/' + val.getFullYear();
  var s = String(val);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) { var p = s.substring(0, 10).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  return s;
}
