-- =====================================================================
-- Casi clinici a tappe: scenario, decisioni passo per passo, debriefing.
-- Rieseguibile: si incolla tutto nel SQL Editor di Supabase e si preme Run.
-- Non cancella le risposte gia' date; aggiorna il testo dei casi con lo stesso codice.
-- File generato da casi/genera_sql.py partendo da casi/casi.json: modificare quelli.
--
-- Regole (tutte controllate qui nel database, non nell'app):
--  * chi vede la sezione lo decide casi_impostazioni.aperto_a
--    (all'inizio: solo coordinatore e referenti);
--  * coordinatore e referenti vedono anche i casi in bozza, gli altri solo i pubblicati;
--  * le risposte giuste, i commenti e il debriefing arrivano solo dopo aver risposto;
--  * conta solo la prima risposta di ognuno a ogni tappa (le percentuali del gruppo
--    sono anonime: nessuno vede le scelte di un altro);
--  * le tabelle non si leggono direttamente: solo tramite le funzioni casi_*.
-- =====================================================================

create table if not exists public.casi_impostazioni (
  id        int primary key default 1 check (id = 1),
  aperto_a  ruolo_utente[] not null default '{coordinatore,referente}'
);
insert into public.casi_impostazioni (id) values (1) on conflict (id) do nothing;

create table if not exists public.casi (
  id             bigint generated always as identity primary key,
  codice         text not null unique,
  titolo         text not null,
  stato          text not null default 'bozza' check (stato in ('bozza', 'pubblicato')),
  contenuto      jsonb not null,
  creato         timestamptz not null default now(),
  pubblicato_il  timestamptz
);

create table if not exists public.casi_risposte (
  caso_id    bigint not null references public.casi(id) on delete cascade,
  utente_id  uuid not null references public.profili(id) on delete cascade,
  tappa      int not null check (tappa >= 0),
  scelta     int not null check (scelta >= 0),
  creato     timestamptz not null default now(),
  primary key (caso_id, utente_id, tappa)
);

alter table public.casi_impostazioni enable row level security;
alter table public.casi enable row level security;
alter table public.casi_risposte enable row level security;
revoke all on public.casi_impostazioni, public.casi, public.casi_risposte from anon, authenticated;

-- L'utente collegato puo' usare la sezione? (il coordinatore sempre)
create or replace function public.casi_visibile() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mio_ruolo() = 'coordinatore'
    or public.mio_ruolo() = any (select unnest(aperto_a) from public.casi_impostazioni where id = 1), false);
$$;

-- Coordinatore e referenti: vedono anche le bozze
create or replace function public.casi_responsabile() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mio_ruolo() in ('coordinatore', 'referente'), false);
$$;

-- Il caso, se l'utente collegato puo' aprirlo
create or replace function public.casi_leggi(p_id bigint) returns public.casi
language plpgsql stable security definer set search_path = public as $$
declare c public.casi;
begin
  if not public.casi_visibile() then raise exception 'Sezione non disponibile'; end if;
  select * into c from public.casi where id = p_id;
  if c.id is null or not (c.stato = 'pubblicato' or public.casi_responsabile()) then
    raise exception 'Caso non trovato';
  end if;
  return c;
end $$;

-- Una tappa senza soluzioni: solo testo, parametri, domanda e opzioni
create or replace function public.casi_tappa_senza_soluzione(t jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_object('titolo', t->'titolo', 'situazione', t->'situazione', 'parametri', t->'parametri',
    'domanda', t->'domanda',
    'opzioni', (select jsonb_agg(o->'testo' order by n) from jsonb_array_elements(t->'opzioni') with ordinality x(o, n)));
$$;

-- Esito di una scelta: risposta giusta, commenti, spiegazione e scelte del gruppo (anonime)
create or replace function public.casi_esito(c public.casi, p_tappa int, p_scelta int) returns jsonb
language sql stable security definer set search_path = public as $$
  with t as (select c.contenuto->'tappe'->p_tappa as t),
  opz as (select (n - 1)::int as i, o from t, jsonb_array_elements(t.t->'opzioni') with ordinality x(o, n))
  select jsonb_build_object(
    'tappa', p_tappa,
    'scelta', p_scelta,
    'corretta', (select i from opz where coalesce((o->>'corretta')::boolean, false) limit 1),
    'commenti', (select jsonb_agg(o->'commento' order by i) from opz),
    'spiegazione', (select t->'spiegazione' from t),
    'gruppo', (select jsonb_agg((select count(*) from public.casi_risposte r
                 where r.caso_id = c.id and r.tappa = p_tappa and r.scelta = opz.i) order by i) from opz),
    'risposte_gruppo', (select count(*) from public.casi_risposte r where r.caso_id = c.id and r.tappa = p_tappa));
$$;

-- Stato per l'app: mostrare la scheda? quanti casi pubblicati non ancora iniziati?
create or replace function public.casi_stato() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'visibile', public.casi_visibile(),
    'coordinatore', public.mio_ruolo() = 'coordinatore',
    'responsabile', public.casi_responsabile(),
    'aperto_a', (select aperto_a from public.casi_impostazioni where id = 1),
    'da_fare', case when public.casi_visibile() then
      (select count(*) from public.casi c where c.stato = 'pubblicato'
        and not exists (select 1 from public.casi_risposte r where r.caso_id = c.id and r.utente_id = auth.uid())) else 0 end);
$$;

-- Elenco dei casi (senza contenuto), i piu' recenti in alto
create or replace function public.casi_elenco() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.casi_visibile() then raise exception 'Sezione non disponibile'; end if;
  return coalesce((select json_agg(x order by x.ordine desc) from (
    select c.id, c.codice, c.titolo, c.stato, c.pubblicato_il, coalesce(c.pubblicato_il, c.creato) as ordine,
      c.contenuto->>'sottotitolo' as sottotitolo, c.contenuto->>'area' as area,
      c.contenuto->>'durata' as durata, c.contenuto->>'autore' as autore,
      jsonb_array_length(c.contenuto->'tappe') as n_tappe,
      (select count(*) from public.casi_risposte r where r.caso_id = c.id and r.utente_id = auth.uid()) as mie,
      (select count(distinct r.utente_id) from public.casi_risposte r where r.caso_id = c.id) as partecipanti
    from public.casi c
    where c.stato = 'pubblicato' or public.casi_responsabile()) x), '[]'::json);
end $$;

-- Apre un caso: tappe senza soluzioni + esiti delle tappe gia' risposte + debriefing se finito
create or replace function public.casi_apri(p_id bigint) returns json
language plpgsql stable security definer set search_path = public as $$
declare c public.casi; v_n int; v_mie int;
begin
  c := public.casi_leggi(p_id);
  v_n := jsonb_array_length(c.contenuto->'tappe');
  select count(*) into v_mie from public.casi_risposte where caso_id = c.id and utente_id = auth.uid();
  return json_build_object(
    'id', c.id, 'codice', c.codice, 'stato', c.stato, 'pubblicato_il', c.pubblicato_il,
    'titolo', c.contenuto->'titolo', 'sottotitolo', c.contenuto->'sottotitolo', 'area', c.contenuto->'area',
    'autore', c.contenuto->'autore', 'durata', c.contenuto->'durata', 'avvertenza', c.contenuto->'avvertenza',
    'presentazione', c.contenuto->'presentazione',
    'tappe', (select jsonb_agg(public.casi_tappa_senza_soluzione(t) order by n)
              from jsonb_array_elements(c.contenuto->'tappe') with ordinality x(t, n)),
    'esiti', (select coalesce(jsonb_agg(public.casi_esito(c, r.tappa, r.scelta) order by r.tappa), '[]'::jsonb)
              from public.casi_risposte r where r.caso_id = c.id and r.utente_id = auth.uid()),
    'debriefing', case when v_mie >= v_n then c.contenuto->'debriefing' end);
end $$;

-- Risponde a una tappa. Si registra solo la prima risposta; rifacendo il caso si vede l'esito ma non si conta.
create or replace function public.casi_rispondi(p_id bigint, p_tappa int, p_scelta int) returns json
language plpgsql volatile security definer set search_path = public as $$
declare c public.casi; v_n int; v_e jsonb;
begin
  c := public.casi_leggi(p_id);
  v_n := jsonb_array_length(c.contenuto->'tappe');
  if p_tappa is null or p_tappa < 0 or p_tappa >= v_n then raise exception 'Tappa non valida'; end if;
  if p_scelta is null or p_scelta < 0 or p_scelta >= jsonb_array_length(c.contenuto->'tappe'->p_tappa->'opzioni') then
    raise exception 'Scelta non valida';
  end if;
  insert into public.casi_risposte (caso_id, utente_id, tappa, scelta) values (c.id, auth.uid(), p_tappa, p_scelta)
    on conflict do nothing;
  v_e := public.casi_esito(c, p_tappa, p_scelta);
  return (v_e || jsonb_build_object('debriefing', case when p_tappa = v_n - 1 then c.contenuto->'debriefing' end))::json;
end $$;

-- Solo coordinatore: pubblica (vero) o rimette in bozza (falso) un caso
create or replace function public.casi_pubblica(p_id bigint, p_si boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if public.mio_ruolo() is distinct from 'coordinatore' then raise exception 'Solo il coordinatore'; end if;
  update public.casi set stato = case when p_si then 'pubblicato' else 'bozza' end,
    pubblicato_il = case when p_si then coalesce(pubblicato_il, now()) else null end
  where id = p_id;
end $$;

-- Solo coordinatore: apre la sezione a tutti (vero) o la riporta a coordinatore e referenti (falso)
create or replace function public.casi_apri_a_tutti(p_si boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if public.mio_ruolo() is distinct from 'coordinatore' then raise exception 'Solo il coordinatore'; end if;
  update public.casi_impostazioni
    set aperto_a = case when p_si then '{infermiere,referente,coordinatore}'::ruolo_utente[] else '{coordinatore,referente}'::ruolo_utente[] end
  where id = 1;
end $$;

revoke execute on function public.casi_visibile(), public.casi_responsabile(), public.casi_leggi(bigint),
  public.casi_tappa_senza_soluzione(jsonb), public.casi_esito(public.casi, int, int), public.casi_stato(),
  public.casi_elenco(), public.casi_apri(bigint), public.casi_rispondi(bigint, int, int),
  public.casi_pubblica(bigint, boolean), public.casi_apri_a_tutti(boolean)
  from public, anon;
revoke execute on function public.casi_leggi(bigint), public.casi_tappa_senza_soluzione(jsonb),
  public.casi_esito(public.casi, int, int) from authenticated;
grant execute on function public.casi_stato(), public.casi_elenco(), public.casi_apri(bigint),
  public.casi_rispondi(bigint, int, int), public.casi_pubblica(bigint, boolean), public.casi_apri_a_tutti(boolean)
  to authenticated;

-- Casi (da casi/casi.json)
insert into public.casi (codice, titolo, stato, pubblicato_il, contenuto) values
  ('stemi-fv-notte', 'Dolore toracico alle tre di notte', 'pubblicato', now(), '{"codice": "stemi-fv-notte", "titolo": "Dolore toracico alle tre di notte", "sottotitolo": "Dall''ECG in triage all''arresto in FV monitorizzato, fino al ROSC", "area": "ALS · Sindrome coronarica acuta", "autore": "Coordinamento infermieristico PS (caso di esempio)", "durata": "8 minuti", "avvertenza": "Caso didattico inventato a scopo formativo: nessun riferimento a pazienti reali. Le scelte cliniche seguono le linee guida ERC 2025 (recepite da IRC) e ESC 2023 sulle sindromi coronariche acute; i protocolli aziendali restano il riferimento operativo.", "presentazione": {"testo": "Ore 03:10. Un uomo di 62 anni arriva in Pronto Soccorso a piedi, accompagnato dalla moglie. Da circa 40 minuti ha un dolore oppressivo dietro lo sterno che si irradia al braccio sinistro e alla mandibola. È pallido e sudato. Fuma da 30 anni, è iperteso e prende ramipril. Nessuna allergia nota.", "parametri": {"FC": "62", "PA": "110/70", "SpO2": "96%", "FR": "20", "GCS": "15", "Dolore": "8/10"}}, "tappe": [{"titolo": "Triage", "situazione": "Sei l''infermiere di triage. In sala d''attesa ci sono altri sei pazienti. I parametri del signore, per ora, sono nella norma.", "parametri": {"FC": "62", "PA": "110/70", "SpO2": "96%", "FR": "20", "GCS": "15", "Dolore": "8/10"}, "domanda": "Qual è la tua priorità?", "opzioni": [{"testo": "ECG a 12 derivazioni entro 10 minuti dal primo contatto, mostrato subito al medico", "corretta": true, "commento": "Giusto. Nel dolore toracico sospetto l''ECG va registrato e letto entro 10 minuti: è l''esame che decide la strada della riperfusione."}, {"testo": "Prelievo per la troponina e attesa del risultato prima di fare l''ECG", "corretta": false, "commento": "No. La troponina serve, ma non deve mai ritardare l''ECG né la riperfusione di uno STEMI."}, {"testo": "Nitroglicerina sublinguale subito, poi rivalutazione del dolore", "corretta": false, "commento": "No. Prima serve l''ECG: senza sapere che infarto è (e quale ventricolo coinvolge) i nitrati possono essere pericolosi."}, {"testo": "Sala d''attesa con rivalutazione tra 30 minuti, visto che i parametri sono stabili", "corretta": false, "commento": "No. Parametri normali non escludono un infarto in corso: il rischio di aritmie maligne è massimo nelle prime ore."}], "spiegazione": "Le linee guida ESC 2023 chiedono un ECG a 12 derivazioni interpretato entro 10 minuti dal primo contatto sanitario in ogni paziente con sospetta sindrome coronarica acuta. Il dolore toracico tipico ha alta priorità secondo il protocollo di triage in uso, anche con parametri vitali normali."}, {"titolo": "L''ECG", "situazione": "L''ECG mostra un sopraslivellamento del tratto ST in II, III e aVF, con sottoslivellamento speculare in I e aVL: STEMI inferiore. Il medico attiva la rete per l''angioplastica primaria. Il paziente è in sala emergenza, monitorizzato, con un accesso venoso. La pressione scende un po''.", "parametri": {"FC": "56", "PA": "98/62", "SpO2": "96%", "FR": "20", "GCS": "15", "Dolore": "8/10"}, "domanda": "Mentre si organizza il trasferimento in emodinamica, cosa fai?", "opzioni": [{"testo": "Ossigeno con maschera reservoir a 15 L/min: nell''infarto serve sempre", "corretta": false, "commento": "No. Con SpO2 al 96% l''ossigeno non serve: si dà solo se la saturazione scende sotto il 90%."}, {"testo": "Registro le derivazioni destre (V4R), applico le piastre adesive del defibrillatore e non do ossigeno di routine", "corretta": true, "commento": "Giusto. V4R cerca l''infarto del ventricolo destro, le piastre già applicate permettono lo shock immediato in caso di aritmia."}, {"testo": "Nitroglicerina sublinguale per il dolore", "corretta": false, "commento": "No. Pressione ai limiti e possibile coinvolgimento del ventricolo destro: i nitrati possono provocare un''ipotensione grave."}, {"testo": "Stacco il monitor per guadagnare tempo nel trasferimento", "corretta": false, "commento": "No. Il paziente deve restare monitorizzato, con defibrillatore pronto, per tutto il percorso."}], "spiegazione": "Secondo ESC 2023 l''ossigeno è indicato solo se la SpO2 è inferiore al 90%. Nello STEMI inferiore va cercato il coinvolgimento del ventricolo destro (derivazioni destre, V4R): in quel caso nitrati e farmaci che riducono il precarico vanno evitati. Un paziente con STEMI in fase acuta è ad alto rischio di fibrillazione ventricolare: monitor continuo e piastre applicate."}, {"titolo": "Ore 03:32", "situazione": "Mentre lo spostate sulla barella per il trasferimento, il paziente dice «mi gira la testa» e perde coscienza. Al monitor compare una fibrillazione ventricolare. Le piastre sono già applicate e il defibrillatore è acceso accanto al letto.", "parametri": {"Ritmo": "FV", "FC": "—", "PA": "—", "SpO2": "—", "GCS": "3"}, "domanda": "Arresto testimoniato e monitorizzato, defibrillatore pronto. Cosa fai per primo?", "opzioni": [{"testo": "Fino a tre shock in rapida successione, controllando il ritmo dopo ognuno; se la FV persiste, compressioni subito", "corretta": true, "commento": "Giusto. È la situazione in cui le linee guida ammettono gli shock in sequenza: ogni secondo di ritardo riduce la probabilità che lo shock funzioni."}, {"testo": "Due minuti di RCP e solo dopo il primo shock", "corretta": false, "commento": "No. Con il defibrillatore già collegato lo shock va erogato subito, senza un ciclo di RCP prima."}, {"testo": "Adrenalina 1 mg in vena subito, poi lo shock", "corretta": false, "commento": "No. Nei ritmi defibrillabili l''adrenalina arriva solo dopo il terzo shock."}, {"testo": "Cerco il polso carotideo per 30 secondi prima di decidere", "corretta": false, "commento": "No. Il controllo del polso non deve superare i 10 secondi, e qui ritmo e quadro clinico sono già chiari."}], "spiegazione": "ERC 2025 (capitolo ALS): in un arresto testimoniato e monitorizzato con defibrillatore subito disponibile si possono considerare fino a tre shock in rapida successione. Questi shock iniziali contano come il primo shock dell''algoritmo. Energia del primo shock: 130-150 J per le onde bifasiche pulsate, almeno 150 J per le altre bifasiche (secondo il defibrillatore in uso), con possibile aumento dopo uno shock inefficace."}, {"titolo": "FV che non cede", "situazione": "I tre shock iniziali non hanno interrotto la fibrillazione ventricolare. Il team ha iniziato le compressioni toraciche, si ventila con pallone e maschera, l''accesso venoso funziona.", "parametri": {"Ritmo": "FV", "FC": "—", "PA": "—", "SpO2": "—", "GCS": "3"}, "domanda": "Quando somministri adrenalina e amiodarone?", "opzioni": [{"testo": "Subito tutti e due, perché sono già stati erogati tre shock", "corretta": false, "commento": "No. È l''errore più frequente: i tre shock in sequenza valgono come il primo shock dell''algoritmo."}, {"testo": "Dopo il terzo shock dell''algoritmo: adrenalina 1 mg e amiodarone 300 mg (i tre shock iniziali contano come il primo)", "corretta": true, "commento": "Giusto. Adrenalina poi ogni 3-5 minuti; amiodarone 150 mg dopo il quinto shock."}, {"testo": "Adrenalina subito e poi ogni 2 minuti; l''amiodarone non serve", "corretta": false, "commento": "No. Adrenalina dopo il terzo shock e poi ogni 3-5 minuti; l''amiodarone è indicato nella FV refrattaria."}, {"testo": "Amiodarone 150 mg dopo ogni shock", "corretta": false, "commento": "No. Amiodarone 300 mg dopo il terzo shock e 150 mg dopo il quinto, non a ogni shock."}], "spiegazione": "ERC 2025: nei ritmi defibrillabili adrenalina 1 mg dopo il terzo shock, ripetuta ogni 3-5 minuti; amiodarone 300 mg dopo il terzo shock e 150 mg dopo il quinto. Se l''amiodarone non è disponibile si può usare lidocaina 100 mg (ulteriori 50 mg dopo il quinto shock). Se la FV persiste dopo tre shock falliti si può considerare di spostare le piastre in posizione antero-posteriore (cambio di vettore). Intanto si cercano le cause reversibili (4 I e 4 T): qui la causa è la trombosi coronarica."}, {"titolo": "Il ROSC", "situazione": "Dopo il secondo shock dell''algoritmo compare un ritmo organizzato e c''è polso: ritorno della circolazione spontanea (ROSC). Il paziente resta incosciente e l''anestesista lo intuba. È ventilato con ossigeno al 100%.", "parametri": {"Ritmo": "Sinusale", "FC": "98", "PA": "85/50", "PAM": "62", "SpO2": "100%", "EtCO2": "38", "GCS": "3 (sedato)", "T": "36,4 °C"}, "domanda": "Quali obiettivi imposti nelle prime ore dopo il ROSC?", "opzioni": [{"testo": "SpO2 al 100% con ossigeno al massimo: più ossigeno protegge il cervello", "corretta": false, "commento": "No. Dopo il ROSC si evitano sia l''ipossia sia l''iperossia: l''ossigeno va ridotto appena la SpO2 è affidabile."}, {"testo": "SpO2 94-98%, pressione arteriosa media sopra 60-65 mmHg, ECG a 12 derivazioni e coronarografia immediata, prevenzione della febbre", "corretta": true, "commento": "Giusto. Sono gli obiettivi ERC-ESICM 2025; con un sopraslivellamento ST chiaro la coronarografia ha la precedenza."}, {"testo": "Coronarografia rimandata di 24 ore: prima si stabilizza in terapia intensiva", "corretta": false, "commento": "No. Con ST sopraslivellato all''ECG la coronarografia è immediata: l''arresto è stato causato proprio dall''occlusione coronarica."}, {"testo": "Raffreddamento rapido fino a 30 °C", "corretta": false, "commento": "No. Le linee guida chiedono di prevenire la febbre (temperatura fino a 37,5 °C), non di raggiungere un''ipotermia profonda."}], "spiegazione": "ERC-ESICM 2025 (cure post-rianimazione): titolare l''ossigeno per una SpO2 del 94-98%, evitare l''ipotensione con una pressione arteriosa media sopra 60-65 mmHg, dare priorità alla coronarografia immediata quando l''ECG mostra un chiaro sopraslivellamento ST, e nei pazienti che restano in coma prevenire la febbre (temperatura fino a 37,5 °C) per 36-72 ore."}], "debriefing": {"testo": "Il paziente è stato portato in emodinamica alle 04:05: occlusione della coronaria destra, trattata con angioplastica e stent. Estubato in terza giornata, senza deficit neurologici. Il fattore che ha fatto la differenza: l''arresto è avvenuto con il paziente monitorizzato e le piastre già applicate, e il primo shock è partito in pochi secondi.", "punti": ["Dolore toracico sospetto: ECG a 12 derivazioni entro 10 minuti, anche con parametri vitali normali.", "Ossigeno solo se la SpO2 è sotto il 90%. Nello STEMI inferiore si registra V4R prima di pensare ai nitrati.", "STEMI in fase acuta = paziente ad alto rischio di FV: monitor continuo e piastre applicate, anche durante i trasferimenti.", "FV testimoniata e monitorizzata con defibrillatore pronto: fino a tre shock in rapida successione, che contano come il primo shock dell''algoritmo.", "Adrenalina 1 mg e amiodarone 300 mg dopo il terzo shock; adrenalina ogni 3-5 minuti; amiodarone 150 mg dopo il quinto.", "Dopo il ROSC: SpO2 94-98%, pressione arteriosa media sopra 60-65 mmHg, coronarografia immediata se c''è ST sopraslivellato, prevenzione della febbre."], "domande_briefing": ["Nel nostro PS quanto tempo passa davvero tra l''arrivo e l''ECG di un dolore toracico?", "Chi decide di applicare le piastre a un paziente con STEMI, e quando?", "Il nostro defibrillatore usa un''onda bifasica pulsata o un''altra bifasica? Con quale energia parte?"], "fonti": [{"titolo": "ERC Guidelines 2025 - Adult advanced life support (Resuscitation)", "link": "https://www.resuscitationjournal.com/article/S0300-9572(25)00281-3/fulltext"}, {"titolo": "IRC - Cap. 5 Advanced Life Support per adulti (traduzione italiana)", "link": "https://www.ircouncil.it/wp-content/uploads/2026/07/CAPITOLO_5-ALS.pdf"}, {"titolo": "ERC-ESICM Guidelines 2025 - Adult post-resuscitation care (Resuscitation)", "link": "https://www.resuscitationjournal.com/article/S0300-9572(25)00321-1/fulltext"}, {"titolo": "ESC Guidelines 2023 for the management of acute coronary syndromes (European Heart Journal)", "link": "https://doi.org/10.1093/eurheartj/ehad191"}]}}'::jsonb)
on conflict (codice) do update set titolo = excluded.titolo, contenuto = excluded.contenuto;
