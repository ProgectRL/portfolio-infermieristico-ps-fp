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
