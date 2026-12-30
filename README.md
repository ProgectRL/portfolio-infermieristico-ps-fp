# Portfolio infermieristico PS FP

App web per raccogliere, per ogni infermiere, i corsi e gli attestati di **emergenza-urgenza** (anche quelli fatti fuori dall'azienda).

- **Infermiere**: vede e gestisce solo i propri corsi (aggiunge, modifica, elimina).
- **Referente** e **Coordinatore**: oltre ai propri, vedono il quadro di tutto il reparto, con filtri, avvisi di scadenza ed esportazione in CSV per Excel.
- Catalogo corsi: ALS, ILS, Master coordinamento, Master Area Critica, Corso perfezionamento ecografico, Istruttore IRC BLSD, Istruttore IRC ALS, Istruttore Triage Regione Lombardia, ATLS, ATCN, Trauma Bay, Master Pronto Soccorso, Master in Ecografia (ambito ecografico nelle note), Istruttore scuola ecografica infermieristica (Società nelle note), **Altro** (nome libero).
- Per ogni attestato: anno, ente (facoltativo), scadenza (facoltativa, proposta in automatico: ALS e ILS 2 anni, ATLS e ATCN 4 anni), note.
- Accesso con codice e password iniziale; ognuno **può** cambiarla quando vuole con il pulsante *Password* in alto.
- Ognuno ha un'**icona** (240: 120 a tema emergenza come cuori, tracce ECG, monitor, sirene, siringhe, e 120 animali), assegnata a caso e modificabile cliccandoci sopra in alto a destra.

L'interfaccia è pubblicata su **GitHub Pages**; i dati stanno su **Supabase** (database con permessi applicati lato server, server in Europa).

## Provarla subito (modalità demo)

Finché `config.js` è vuoto l'app gira in modalità demo, con dati di prova salvati solo nel browser.
Accessi di prova: `I001` (infermiere), `R001` (referente), `C001` (coordinatore), password `demo`.

---

## Guida passo passo

### 1. Creare il progetto Supabase (5 minuti)

1. Vai su <https://supabase.com>, clicca **Start your project** e registrati (va bene anche con l'account GitHub).
2. **New project**:
   - Name: `portfolio-infermieristico`
   - Database password: generane una e salvala in un posto sicuro
   - **Region: Central EU (Frankfurt)** ← importante per il GDPR
   - Piano: Free
3. Attendi un paio di minuti che il progetto sia pronto.

### 2. Creare il database

1. Nel menu a sinistra apri **SQL Editor** → **New query**.
2. Copia tutto il contenuto di [`supabase/01_schema.sql`](supabase/01_schema.sql), incollalo e premi **Run**.
3. Deve comparire "Success. No rows returned".

### 3. Chiudere le registrazioni libere

Gli account li crei solo tu con l'importazione, nessuno deve potersi registrare da solo.

1. **Authentication** → **Sign In / Providers** (o **Providers**) → **Email**:
   - disattiva **Allow new users to sign up**
   - disattiva **Confirm email** (le email sono fittizie, si accede con il codice)
2. Salva.

### 4. Collegare l'app al database

1. **Project Settings** → **API** (o **Data API** / **API Keys**).
2. Copia **Project URL** e la chiave **anon public** (detta anche *publishable*).
3. Apri il file `config.js` del repository e incollale:

```js
SUPABASE_URL: "https://xxxxxxxx.supabase.co",
SUPABASE_ANON_KEY: "eyJhbGciOi...",
```

La chiave *anon* può stare su GitHub: da sola non permette di leggere nulla, i permessi li decide il database.
**Non mettere mai su GitHub la chiave `service_role` (o *secret*)**: quella serve solo al punto 5, sul tuo PC.

### 5. Importare l'elenco del personale

> Per una persona nuova non serve più: il coordinatore la aggiunge dall'app, scheda **Personale** (vedi `cambiturno/ISTRUZIONI.md`). Questo metodo resta per importazioni in blocco.

Prepara un file CSV (da Excel: *Salva con nome → CSV UTF-8*) con queste colonne, come in [`import/elenco_esempio.csv`](import/elenco_esempio.csv):

| codice | cognome | nome | ruolo | password |
|---|---|---|---|---|
| 12345 | Rossi | Giulia | infermiere | PasswordIniziale1 |

- `ruolo`: `infermiere`, `referente` oppure `coordinatore` (vuoto = infermiere)
- `password`: la password iniziale, almeno 3 caratteri. Ognuno può poi sceglierne una personale (almeno 6 caratteri).
- **Tieni questo file sul tuo PC**, non caricarlo su GitHub.

**Metodo A, senza chiavi (consigliato).** Trasforma il CSV in comandi SQL e incollali nello SQL Editor:

```bat
python import\csv_a_sql.py C:\percorso\elenco.csv > importa.sql
```

Apri `importa.sql`, copia tutto in **SQL Editor → New query → Run**. Per ogni riga vedi l'esito: `CREATO`, `GIA PRESENTE` o `SCARTATO` con il motivo.

**Metodo B, con la chiave segreta.** Da **Project Settings → API Keys** copia la chiave *secret* (`sb_secret_...`), poi:

```bat
set SUPABASE_URL=https://xxxxxxxx.supabase.co
set SUPABASE_SERVICE_KEY=la-chiave-secret
python import\importa_utenti.py C:\percorso\elenco.csv
```

In entrambi i casi chi è già presente viene saltato: puoi rilanciare quando arrivano nuovi colleghi.

### 6. Pubblicare su GitHub Pages

1. Nel repository: **Settings** → **Pages**.
2. *Source*: **Deploy from a branch**, branch `main`, cartella `/ (root)` → **Save**.
3. Dopo un minuto l'app è online su `https://<tuo-utente>.github.io/portfolio-infermieristico-ps-fp/`.

> Con un account GitHub gratuito, GitHub Pages funziona solo se il repository è **pubblico**.
> Non è un problema: nel repository c'è solo il codice dell'app, nessun dato personale.
> Per renderlo pubblico: **Settings** → in fondo **Change repository visibility** → Public.

### 7. Prova finale

1. Entra con un codice di prova e prova il pulsante *Password*.
2. Entra come infermiere: devi vedere solo i tuoi corsi e nessuna scheda "Panoramica".
3. Entra come coordinatore: devi vedere la scheda "Panoramica reparto" con tutti.

---

## Gestione ordinaria

Comandi pronti in [`supabase/02_comandi_utili.sql`](supabase/02_comandi_utili.sql) (da lanciare nello SQL Editor):
cambiare ruolo a una persona, disattivare chi lascia il reparto, aggiungere un corso al catalogo.

**Password dimenticata**: in Supabase → **Authentication** → **Users**, cerca `codice@portfolio.local`, menu `…` → imposta una nuova password e comunicala alla persona.

## Quiz del giorno (ERC 2025 / IRC)

Una domanda a risposta multipla al giorno, uguale per tutti, con spiegazione e fonte dopo la risposta.
Si risponde una sola volta; la scheda "Le mie risposte" serve per ripassare.

- Installazione: incolla [`supabase/04_quiz.sql`](supabase/04_quiz.sql) nello SQL Editor e premi Run (rieseguibile).
- Revisione: il coordinatore apre **Quiz del giorno → Revisione** e spunta "Approvata". La rotazione usa solo le domande approvate.
- Periodo di prova: il quiz lo vede solo il coordinatore. Per aprirlo a tutti:
  `update public.quiz_impostazioni set aperto_a = '{infermiere,referente,coordinatore}';`
- Modificare le domande: `quiz/domande.py` → `python3 quiz/domande.py quiz/domande.json` → `python3 quiz/genera_sql.py` → rieseguire `04_quiz.sql` (le approvazioni restano).

## Profilo ospite

Ruolo `ospite`, per esterni al reparto. Il coordinatore lo crea da **Personale → Aggiungi una persona → Ruolo: Ospite** (codice `OSP...`, senza email).

- Vede: Home, Quiz del giorno, Casi clinici e Allenamento (se aperti agli infermieri), i soli **link** della Biblioteca, Corsi e convegni (sola lettura, senza l'icona di chi inserisce), Informazioni.
- Non vede: Portfolio, Reparto, Cambi turno, Segnalazioni, file caricati in Biblioteca, percentuali del gruppo, icone dei colleghi. Non conta nelle statistiche.
- Installazione: [`supabase/18_profilo_ospite.sql`](supabase/18_profilo_ospite.sql) nello SQL Editor, Run (rieseguibile). Da rieseguire dopo 04, 08, 10, 11 o 16.
- Nel database `mio_ruolo()` è null per l'ospite: ogni sezione nuova nasce chiusa agli ospiti e si apre solo con `e_ospite()`. Nell'app i testi sul reparto hanno la classe `no-ospite`.

## Corsi e convegni

Scheda **Corsi e convegni**: bacheca dove chiunque può segnalare ai colleghi un corso o un convegno.

- Data dell'evento obbligatoria (più eventuale data di fine): il giorno dopo la voce si cancella da sola, insieme al PDF.
- Serve un **PDF** (solo PDF, massimo 5 MB, limite dell'archivio) oppure un **link**; nota breve facoltativa (300 caratteri).
- Anonimo: agli altri si mostra solo l'icona di chi ha inserito. Elimina: chi l'ha inserito o il coordinatore. Massimo 20 eventi in programma per persona.
- Installazione: [`supabase/16_convegni.sql`](supabase/16_convegni.sql) nello SQL Editor, Run (rieseguibile). Crea anche l'archivio file privato `convegni`.

## Segnalazioni e proposte

Scheda **Segnalazioni**: ogni utente scrive al coordinatore (segnalazione di un problema o proposta di miglioramento) e il coordinatore risponde nella stessa conversazione, come in una chat.

- Ognuno vede **solo le proprie** conversazioni; il coordinatore le vede tutte. I referenti non vedono quelle degli altri.
- Controlli nel database: tabelle senza accesso diretto, solo funzioni `seg_*` ([`supabase/05_segnalazioni.sql`](supabase/05_segnalazioni.sql), rieseguibile).
- Stati: *Nuova*, *In lavorazione* (automatico alla prima risposta), *Chiusa* (la sceglie il coordinatore; se l'utente riscrive si riapre).
- Bollino rosso con i messaggi da leggere, controllato ogni minuto ad app aperta. Spunta "✓ Letto" sui propri messaggi.
- Periodo di prova: la vede solo il coordinatore. Si apre a tutti con il pulsante **Apri a tutti** in cima alla scheda.
- Freno anti-raffica: massimo 30 messaggi in 24 ore per persona (non vale per il coordinatore).
- Avviso email al coordinatore a ogni nuovo messaggio (tramite lo script del cambiturno, `Portfolio.gs`, funzione `segnalazione`; massimo uno ogni 10 minuti per conversazione).

## Allenamento (sfida personale)

Sezione separata dal quiz del giorno, con tre modalità: **Riconosci il ritmo** (10 tracciati al monitor o su carta, poi la scheda con la condotta ERC 2025),
**Sopravvivenza** (si parte con 1 vita, massimo 3, difficoltà crescente, ogni 25 esatte di fila si guadagna una vita) e **Livelli per area** (ALS, SCA, Trauma, Ritmi:
3 livelli da 10 domande, si supera con 8). Premi 1-5 solo estetici e privati (strumenti, gradi, cornici, colori d'accento, temi).

- Contenuti: `allenamento/fonti/` + `quiz/domande.json`; `python3 allenamento/genera.py [cartella riconosci-ritmo]` rigenera
  `supabase/10_allenamento.sql`, `allenamento/schede.json`, `allenamento/premi.json` e i tracciati (`allenamento/tracciati/`, nomi casuali).
- Eseguire `supabase/10_allenamento.sql` nel SQL Editor (rieseguibile, non tocca partite e premi già ottenuti).
- Visibilità decisa dal database (`allen_impostazioni.aperto_a`, all'inizio coordinatore e referenti); il coordinatore apre a tutti dalla sezione.
- Le soluzioni arrivano solo dopo la risposta (funzioni `allen_*`). In modalità demo la sezione non compare.
- Tracciati reali: PhysioNet (MIT-BIH Arrhythmia, MIT-BIH Malignant Ventricular Ectopy, CU Ventricular Tachyarrhythmia), licenza ODC-By 1.0:
  l'attribuzione è nella sezione, sotto «Fonti e licenze».

## Privacy

- I dati sono in un database UE; ogni infermiere vede solo i propri, i permessi sono applicati dal database (Row Level Security) e non dalla pagina.
- Referenti e coordinatore vedono i dati di tutti in sola lettura.
- Prima di usarla con dati reali, condividila con il **referente privacy / DPO** aziendale: serve un'informativa al personale e va valutato se l'uso di Supabase richiede un accordo sul trattamento dei dati (DPA, disponibile da Supabase).

## Struttura

```
index.html, style.css, app.js   interfaccia
avatars.js                      disegni delle icone (nessuna installazione richiesta)
config.js                       indirizzo e chiave pubblica di Supabase
supabase/01_schema.sql          tabelle, catalogo corsi, permessi
supabase/02_comandi_utili.sql   comandi di gestione
supabase/04_quiz.sql            quiz del giorno (generato da quiz/genera_sql.py)
supabase/03, 09, 15_biblioteca* link della Biblioteca (sezioni a scomparsa per categoria)
quiz.js, quiz/                  quiz del giorno: interfaccia, domande e generatore
import/csv_a_sql.py             CSV del personale -> comandi SQL (metodo senza chiavi)
import/importa_utenti.py        importazione con chiave segreta (solo Python standard)
import/elenco_esempio.csv       esempio di file da importare
```
