# Cambi turno dentro il portfolio

L'interfaccia è nella scheda **Cambi turno** del portfolio. Il "motore" resta
l'Apps Script del cambiturno (account Gmail dedicato): stesso foglio, stesse
email con i pulsanti Accorda/Rifiuta, stesso promemoria delle 08:00.

- `Portfolio.gs` va aggiunto **come nuovo file** al progetto Apps Script.
  `Code.gs` non si tocca: la vecchia app continua a funzionare per tutti.
- Ogni chiamata dal portfolio porta il "lasciapassare" del login. Lo script lo
  verifica presso Supabase, ricava il codice e il ruolo della persona e solo
  allora agisce. Le funzioni di gestione rispondono solo al coordinatore.
- Il collega accorda o rifiuta **solo dal link nell'email**, mai dall'app.

## Installazione (una volta sola, dall'account Gmail del cambiturno)

1. Apri il foglio del cambiturno, poi **Estensioni → Apps Script**.
2. Accanto a "File" premi **+ → Script**, chiamalo `Portfolio` e incolla tutto
   il contenuto di `Portfolio.gs`. Salva (icona del dischetto).
3. In alto scegli la funzione **pfAutorizza** e premi **Esegui**. Google chiede
   un nuovo permesso ("connettersi a un servizio esterno"): concedilo. Nel
   registro deve comparire "risposta 200".
4. **Esegui il deployment → Gestisci deployment →** matita sul deployment
   esistente **→ Versione: Nuova versione → Esegui il deployment**.
   L'indirizzo (…/exec) resta lo stesso, quindi la vecchia app e i link
   nelle email continuano a funzionare.
5. L'indirizzo …/exec va in `config.js`, alla voce `CAMBI_TURNO_URL`.

## Periodo di prova e passaggio a tutti

- Ora la scheda la vede solo il coordinatore (`CAMBI_TURNO_VISIBILE_A` in
  `config.js`) e lo script risponde solo al coordinatore
  (`SOLO_COORDINATORE: true` in `Portfolio.gs`).
- Per aprirla a tutti: in `config.js` metti
  `["infermiere", "referente", "coordinatore"]`, in `Portfolio.gs` metti
  `SOLO_COORDINATORE: false` e pubblica una **nuova versione** del deployment.
- Quando nessuno userà più la vecchia app conviene chiuderla: la pagina
  principale dell'Apps Script può rimandare al portfolio e le vecchie funzioni
  senza controlli (`?api=…`, `resetPin`) vanno disattivate. I link delle email
  e il promemoria restano attivi.

## Note

- Le persone si abbinano tramite il **codice** (uguale nei due sistemi). Chi
  non è nel foglio Utenti del cambiturno vede un messaggio e non può usarlo.
- Chi non ha ancora un'email nel foglio la imposta una volta dalla scheda.
- Le richieste inviate dal portfolio finiscono nello stesso foglio, quindi
  sono visibili anche nella vecchia app (e viceversa).

## Gestione del personale dalla scheda "Personale" (solo coordinatore)

- **Aggiungi**: codice, cognome, nome, ruolo e password provvisoria. L'app crea
  l'account del portfolio (funzione `gp_crea_persona` in Supabase) e aggiunge la
  riga nel foglio Utenti (`aggiungiPersona` in `Portfolio.gs`: nome in
  maiuscolo "COGNOME NOME", PIN casuale non più usato, email vuota, ruolo
  `operatore`).
- **Primo accesso**: la persona entra con codice e password provvisoria e deve
  scegliere una password sua e scrivere la sua email; l'email va nel foglio
  (`impostaEmail`, disponibile a tutti anche nel periodo di prova).
- **Nuova password**: password provvisoria nuova, la persona viene scollegata e
  al prossimo accesso ne sceglie una sua (l'email non viene richiesta di nuovo).
- **Disattiva / Riattiva**: nel portfolio la persona non può più entrare (anche
  le sessioni aperte vengono chiuse); nel foglio la riga resta (le vecchie
  richieste la citano per nome), ma il codice finisce nell'elenco
  `PF_DISATTIVATI` delle proprietà dello script e non compare più tra i colleghi.
- **Email**: il coordinatore può correggerla (`impostaEmailDi`).

Tutte queste funzioni controllano il ruolo lato server: in Supabase rispondono
solo a chi ha ruolo `coordinatore`, in `Portfolio.gs` solo a chi il token
Supabase indica come coordinatore. Non si può agire su se stessi né su un altro
coordinatore.

## Avviso email per le Segnalazioni e proposte

Quando qualcuno scrive nella scheda **Segnalazioni** del portfolio (nuova
segnalazione o nuovo messaggio), l'app chiede a questo script di mandare
un'email al coordinatore.

- Destinatario: l'email del foglio Utenti per il codice `CODICE_COORDINATORE`
  (1043). Per usare un altro indirizzo scrivilo in `EMAIL_SEGNALAZIONI`.
- Il testo dell'email lo legge lo script da Supabase con il lasciapassare di
  chi scrive: nessuno può far partire avvisi su conversazioni non sue.
- Al massimo un'email ogni 10 minuti per conversazione (più messaggi di fila
  = un solo avviso). Le tue risposte non generano email.
- Dopo aver aggiornato `Portfolio.gs` serve **Nuova versione** del deployment
  (punto 4 dell'installazione).
