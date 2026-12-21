# Switch definitivo del cambiturno — lunedì 21/12

Da quel giorno i cambi turno si fanno solo dal portfolio. La vecchia interfaccia si chiude.

## Cosa resta attivo
- I link **Accorda / Rifiuta** nelle email, anche in quelle già inviate.
- Il promemoria a 48 ore e la scadenza a 72 ore (trigger delle 08:00).
- Tutto quello che fa il portfolio: richieste, Gestione, CSV, reinvio email, Personale e Segnalazioni.

## Cosa si chiude
- Chi apre il vecchio indirizzo della web app trova una pagina "I cambi turno si sono spostati" e viene portato al portfolio.
- Il vecchio accesso con PIN, l'indirizzo `?api=...` e l'export `?export=csv` senza login.
- Tutte le funzioni che prima si potevano chiamare dall'esterno. Restano pubbliche solo `doGet`, `doPost`, `checkPendingRequests` (che serve al trigger), `setupDailyTrigger` e `pfAutorizza`.

## Passi (5 minuti, dall'account Gmail del cambiturno)
1. Apri il foglio, poi **Estensioni → Apps Script**.
2. Apri **Code.gs**, seleziona tutto e sostituiscilo con `Code-switch.gs`.
3. Apri **Portfolio.gs**, seleziona tutto e sostituiscilo con `Portfolio-switch.gs`. I due file vanno cambiati insieme.
4. Salva, poi **Esegui il deployment → Gestisci deployment →** matita **→ Nuova versione → Esegui il deployment**.
5. Controlla: apri il vecchio indirizzo …/exec e deve comparire la pagina "si sono spostati". Nel portfolio la scheda Cambi turno deve funzionare come prima.

**Se qualcosa non va:** in Apps Script apri **Cronologia versioni (orologio)** e ripristina la versione precedente di Code.gs e Portfolio.gs, poi pubblica di nuovo una nuova versione.

**Da sistemare a parte:** la pagina https://progectrl.github.io/cambi-turno/ (repository cambi-turno). La parte che gestisce i link delle email deve restare. Se però ha anche una sua interfaccia completa, quella va fatta rimandare al portfolio.
