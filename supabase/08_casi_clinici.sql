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

insert into public.casi (codice, titolo, stato, pubblicato_il, contenuto) values
  ('politrauma-moto', 'Moto contro guardrail', 'pubblicato', now(), '{"codice": "politrauma-moto", "titolo": "Moto contro guardrail", "sottotitolo": "Pneumotorace iperteso, emotorace e frattura di bacino nello stesso paziente", "area": "Trauma · Politrauma", "autore": "Coordinamento infermieristico PS", "durata": "10 minuti", "avvertenza": "Caso didattico inventato a scopo formativo: nessun riferimento a pazienti reali. Le scelte cliniche seguono le linee guida ERC 2025 (recepite da IRC), la linea guida europea sull''emorragia nel trauma (Rossaint 2023), il manuale ETC v5 e il manuale ATLS; i protocolli aziendali e il trauma team leader restano il riferimento operativo.", "presentazione": {"testo": "Ore 17:40. La centrale 118 preallerta il PS: motociclista di 34 anni, uscito di strada a velocità elevata contro un guardrail. Casco integro, sempre cosciente. Lamenta dolore al torace destro e al bacino, respira male. Arriva in 12 minuti in ambulanza con mezzo di soccorso avanzato, su materassino a depressione, con due accessi venosi periferici e ossigeno in maschera reservoir. Non ha la fascia pelvica. Il trauma team è attivato e vi aspetta in sala emergenza.", "parametri": {"FC": "122", "PA": "100/65", "SpO2": "92%", "FR": "28", "GCS": "15", "Dolore": "9/10"}}, "tappe": [{"titolo": "Arrivo in sala", "situazione": "Il paziente viene trasferito sul letto della sala emergenza. Nessuna emorragia esterna importante. Parla, ma a fatica: la via aerea è pervia. Respira veloce e superficiale, il murmure vescicolare a destra è assente, l''emitorace destro si espande poco, la trachea è deviata a sinistra e le giugulari sono turgide. In pochi minuti è peggiorato.", "parametri": {"FC": "138", "PA": "78/50", "SpO2": "84%", "FR": "34", "GCS": "14", "Dolore": "9/10"}, "domanda": "Cosa sospetti e cosa fai?", "opzioni": [{"testo": "Radiografia del torace urgente per confermare la diagnosi prima di qualsiasi manovra", "corretta": false, "commento": "No. Le linee guida chiedono di non ritardare il trattamento per cercare una conferma radiologica. Se l''ecografo è già in mano, l''eFAST può confermarlo in pochi secondi."}, {"testo": "Pneumotorace iperteso: lo segnali subito al team leader e prepari la decompressione immediata, senza aspettare la radiografia", "corretta": true, "commento": "Giusto. La diagnosi di pneumotorace iperteso è clinica: dispnea ingravescente, murmure assente, trachea deviata, giugulari turgide e ipotensione. Si decomprime subito."}, {"testo": "Intubazione e ventilazione meccanica subito, visto che la saturazione è all''84%", "corretta": false, "commento": "No. La ventilazione a pressione positiva fa entrare ancora più aria nella pleura e riduce il ritorno venoso: senza decompressione il paziente può andare in arresto."}, {"testo": "Bolo rapido di 2 litri di cristalloidi per correggere l''ipotensione", "corretta": false, "commento": "No. Qui l''ipotensione è soprattutto ostruttiva: i liquidi non la risolvono, la decompressione sì. E i cristalloidi in grandi volumi peggiorano la coagulopatia."}], "spiegazione": "ATLS (cap. 4, trauma toracico): la diagnosi di pneumotorace iperteso è clinica e il trattamento non va ritardato per la conferma radiologica. ETC v5: la decompressione definitiva è la toracostomia digitale; se non è subito disponibile, decompressione con ago lungo (preferibilmente 8 cm o più) di grosso calibro (14-16 G) al 4°-5° spazio intercostale, linea ascellare anteriore o media (alternativa: 2° spazio intercostale sull''emiclaveare). La decompressione con ago fallisce spesso nell''adulto (40-50%), soprattutto per cannula troppo corta, ed è solo temporanea: deve seguire il drenaggio toracico. ERC 2025: nel paziente traumatizzato con compromissione circolatoria la ventilazione a pressione positiva può rendere iperteso un pneumotorace e peggiorare il ritorno venoso."}, {"titolo": "Il drenaggio toracico", "situazione": "Il medico esegue una toracostomia digitale al 5° spazio intercostale destro, appena davanti alla linea ascellare media: esce aria sotto pressione e poi sangue. Il respiro migliora subito. Viene posizionato un drenaggio toracico da 28 French collegato al sistema di raccolta: nei primi minuti escono 600 mL di sangue.", "parametri": {"FC": "128", "PA": "88/56", "SpO2": "94%", "FR": "26", "GCS": "15", "Drenaggio": "600 mL"}, "domanda": "Come sorvegli il drenaggio nelle ore successive?", "opzioni": [{"testo": "Clampo il drenaggio per qualche ora per fermare il sanguinamento", "corretta": false, "commento": "No. Clampare il drenaggio non ferma l''emorragia: il sangue si accumula nel torace, comprime il polmone e nasconde la perdita reale."}, {"testo": "Guardo il drenaggio solo a fine turno: 600 mL iniziali sono sotto la soglia", "corretta": false, "commento": "No. La soglia iniziale non basta: conta anche quanto sangue continua a uscire nelle ore successive, oltre allo stato emodinamico."}, {"testo": "Annoto subito la quantità iniziale e poi le perdite ogni ora; avviso il medico se il primo drenaggio supera 1.500 mL, se escono più di 200 mL/ora per 2-4 ore o se il paziente resta instabile", "corretta": true, "commento": "Giusto. Sono le soglie che fanno pensare a un emotorace massivo o a un sanguinamento che continua, e quindi a una possibile toracotomia."}, {"testo": "Mi preoccupo solo se il drenaggio smette di gorgogliare", "corretta": false, "commento": "No. Il gorgoglio riguarda l''aria; qui la priorità è misurare il sangue che esce e confrontarlo con la pressione e la frequenza."}], "spiegazione": "ATLS (cap. 4): nell''emotorace il tubo toracico da 28-32 French va posizionato di norma nel 5° spazio intercostale, appena anteriormente alla linea ascellare media. Un deflusso immediato di oltre 1.500 mL (emotorace massivo), un drenaggio superiore a 200 mL/ora per 2-4 ore o la necessità persistente di trasfusioni richiedono l''esplorazione chirurgica, sempre tenendo conto dello stato emodinamico. Il ruolo infermieristico: annotare il drenato iniziale, misurare le perdite a intervalli regolari, controllare pervietà e posizione del sistema e segnalare subito ogni cambiamento."}, {"titolo": "C: da dove sanguina?", "situazione": "Il torace adesso è sotto controllo, ma il paziente resta in shock: è pallido, freddo, sudato. L''eFAST non mostra liquido libero in addome né versamento pericardico. Il paziente lamenta un dolore molto forte al bacino. Un collega propone di girarlo sul fianco per controllare la schiena e di comprimere le creste iliache per capire se il bacino è stabile.", "parametri": {"FC": "134", "PA": "82/50", "SpO2": "95%", "FR": "26", "GCS": "15", "Drenaggio": "640 mL"}, "domanda": "Cosa fai con il bacino?", "opzioni": [{"testo": "Applico subito la fascia pelvica a livello dei grandi trocanteri, con le gambe intraruotate e i piedi legati insieme, senza manovre di stabilità e senza girarlo sul fianco", "corretta": true, "commento": "Giusto. Shock senza altra fonte evidente e dolore al bacino: si sospetta una frattura dell''anello pelvico e si chiude subito il bacino. «Il primo coagulo è il migliore»."}, {"testo": "Prima comprimo le creste iliache per confermare l''instabilità, poi decido se mettere la fascia", "corretta": false, "commento": "No. Le manovre di compressione e distrazione del bacino possono rompere il coagulo e riprendere il sanguinamento. La fascia si mette sul sospetto."}, {"testo": "Lo giriamo sul fianco per l''ispezione del dorso, poi la fascia", "corretta": false, "commento": "No. Nel sospetto di frattura dell''anello pelvico il log-roll va evitato: muove i monconi e disturba l''emostasi. Il dorso si valuta dopo, con tecniche che non ruotano il bacino."}, {"testo": "Applico la fascia all''altezza delle creste iliache, dove si vede meglio", "corretta": false, "commento": "No. Sulle creste iliache o sull''addome la fascia non chiude l''anello pelvico. Va centrata sui grandi trocanteri, all''altezza della sinfisi pubica."}], "spiegazione": "Linea guida europea 2023 (racc. 20): fascia pelvica nella sospetta frattura di bacino con emorragia pericolosa per la vita (1C); chiusura e stabilizzazione dell''anello pelvico il prima possibile nel paziente in shock (1B). ETC v5 (cap. 10): non eseguire mai la manovra di «spring» del bacino ed evitare il log-roll nel sospetto di lesione dell''anello pelvico; la fascia (o un lenzuolo ben stretto se manca) va posizionata sui grandi trocanteri, allineati alla sinfisi pubica, non sulle creste iliache o sull''addome; gambe intraruotate e piedi legati prima di chiudere, chiusura simmetrica e salda ma non eccessiva, perineo libero."}, {"titolo": "Rianimazione emostatica", "situazione": "La fascia pelvica è applicata. Sono passati 45 minuti dall''incidente. I primi esami: emoglobina 10,2 g/dL, lattato 5,8 mmol/L. Il paziente trema, la temperatura è 35,4 °C. Nessun segno di trauma cranico. Il team leader attiva il protocollo trasfusionale per emorragia massiva.", "parametri": {"FC": "130", "PA": "84/52", "SpO2": "95%", "FR": "24", "GCS": "15", "T": "35,4 °C", "Lattato": "5,8"}, "domanda": "Quale pacchetto di interventi è corretto?", "opzioni": [{"testo": "Cristalloidi a volontà fino a riportare la PAS a 120 mmHg, poi si vedrà per il sangue", "corretta": false, "commento": "No. Grandi volumi di cristalloidi diluiscono i fattori della coagulazione, raffreddano il paziente e fanno ripartire il sanguinamento."}, {"testo": "Acido tranexamico solo dopo il risultato del tromboelastogramma", "corretta": false, "commento": "No. L''acido tranexamico si dà il prima possibile, entro 3 ore dal trauma, senza aspettare i test viscoelastici."}, {"testo": "Emoglobina 10,2: il sangue non serve ancora, si ricontrolla domattina", "corretta": false, "commento": "No. Un primo valore di emoglobina normale può nascondere un''emorragia in corso: conta la clinica (shock, lattato alto) e l''emoglobina va ripetuta."}, {"testo": "Acido tranexamico 1 g in 10 minuti e poi 1 g in 8 ore, emoderivati scaldati, PAS obiettivo 80-90 mmHg finché l''emorragia non è controllata, paziente coperto e riscaldato, calcio ionizzato controllato", "corretta": true, "commento": "Giusto. È la rianimazione emostatica: si limita il sanguinamento, si combatte la coagulopatia e si tengono lontani i tre nemici, ipotermia, acidosi e coagulopatia."}], "spiegazione": "Linea guida europea 2023: acido tranexamico il prima possibile ed entro 3 ore, 1 g in 10 minuti poi 1 g in 8 ore (racc. 23, 1A), senza aspettare il test viscoelastico; in assenza di trauma cranico PAS obiettivo 80-90 mmHg (PAM 50-60) finché l''emorragia non è fermata (racc. 13); un''emoglobina iniziale normale non esclude l''emorragia e va ripetuta, il lattato serve a stimare e seguire l''ipoperfusione (racc. 9-10); misure precoci contro la dispersione di calore e riscaldamento fino alla normotermia (racc. 18); monitorare il calcio ionizzato e correggerlo con calcio cloruro, soprattutto in trasfusione massiva (racc. 31). Nel trauma cranico grave l''ipotensione permissiva non si applica: lì l''obiettivo è PAM 80 mmHg o più."}, {"titolo": "Dove va il paziente?", "situazione": "Con fascia, sangue e plasma la pressione sale a 90/60, ma dopo dieci minuti torna a scendere. La radiografia del bacino in sala mostra una frattura a libro aperto dell''anello pelvico. Il drenaggio toracico è fermo a 700 mL. Qualcuno propone di portarlo comunque in TC total body «per avere il quadro completo».", "parametri": {"FC": "136", "PA": "76/48", "SpO2": "95%", "FR": "24", "GCS": "14", "T": "35,8 °C", "Drenaggio": "700 mL"}, "domanda": "Il paziente risponde solo per poco alla rianimazione. Qual è la strada giusta?", "opzioni": [{"testo": "TC total body con mezzo di contrasto prima di decidere, così si conoscono tutte le lesioni", "corretta": false, "commento": "No. La TC è indicata nei pazienti stabili o stabilizzati. Portare in TC un paziente in shock che non risponde significa perdere tempo prezioso, spesso lontano dalla sala."}, {"testo": "Controllo immediato dell''emorragia pelvica: angioembolizzazione o packing extraperitoneale con stabilizzazione del bacino, secondo cosa è disponibile subito; la TC solo se il paziente si stabilizza", "corretta": true, "commento": "Giusto. Il paziente che risponde solo in modo transitorio non va in TC: va dove si ferma il sanguinamento. Se l''angiografia non è disponibile in tempi brevi si fa il packing."}, {"testo": "Togliere la fascia pelvica per permettere la radiografia di controllo", "corretta": false, "commento": "No. La fascia resta finché il bacino non è stabilizzato in modo definitivo: toglierla fa riaprire l''anello e riprendere il sanguinamento."}, {"testo": "Ricovero in osservazione: il drenaggio toracico si è fermato, quindi l''emorragia è finita", "corretta": false, "commento": "No. Il torace ha smesso di sanguinare, il bacino no: il paziente è ancora in shock emorragico."}], "spiegazione": "Linea guida europea 2023: il paziente in shock emorragico con fonte identificata va portato subito al controllo dell''emorragia (racc. 6); le indagini, compresa la TC total body precoce, sono per chi è stabile o si stabilizza durante la rianimazione (racc. 7-8); nella frattura pelvica in shock: chiusura e stabilizzazione precoce dell''anello (racc. 20), packing extraperitoneale temporaneo quando il sanguinamento continua o l''angioembolizzazione non è possibile in tempi brevi (racc. 21); chirurgia di controllo del danno nel paziente gravemente traumatizzato in shock (racc. 19). ERC 2025 (cap. 6, nota alla figura dell''arresto traumatico): con frattura pelvica, shock emorragico e vie aeree stabili la priorità è la fascia pelvica e il trasferimento rapido al controllo dell''emorragia."}], "debriefing": {"testo": "Il paziente è stato portato in sala ibrida: embolizzazione di un ramo dell''arteria iliaca interna e fissazione esterna del bacino. Dopo la stabilizzazione la TC total body ha mostrato fratture costali multiple a destra e una contusione polmonare, senza altre lesioni importanti. Dimesso dalla terapia intensiva in sesta giornata. Le tre cose che hanno fatto la differenza: la decompressione del torace senza aspettare la radiografia, la fascia pelvica messa sul sospetto e la scelta di non perdere tempo in TC con un paziente che non rispondeva.", "punti": ["Valutazione primaria cABCDE: prima l''emorragia catastrofica, poi via aerea, respiro, circolo, neurologico, esposizione.", "Pneumotorace iperteso: diagnosi clinica, decompressione immediata (toracostomia digitale o ago lungo al 4°-5° spazio, linea ascellare anteriore o media), poi drenaggio toracico. Niente attesa della radiografia.", "Emotorace: drenaggio 28-32 French; più di 1.500 mL subito o più di 200 mL/ora per 2-4 ore = valutazione chirurgica per toracotomia.", "Sospetta frattura di bacino in shock: fascia pelvica sui grandi trocanteri, gambe intraruotate, niente «spring» né log-roll.", "Rianimazione emostatica: acido tranexamico entro 3 ore, emoderivati precoci, PAS 80-90 mmHg senza trauma cranico, normotermia, calcio ionizzato.", "Paziente che risponde solo per poco: va al controllo dell''emorragia (angioembolizzazione, packing, chirurgia), non in TC."], "domande_briefing": ["Dove si trovano le fasce pelviche nel nostro PS? Le abbiamo mai provate su un collega?", "Il materiale per toracostomia e drenaggio toracico è pronto in un unico kit? Chi lo controlla?", "Come si attiva da noi il protocollo trasfusionale per emorragia massiva, e quanto ci mette il primo sangue ad arrivare?", "Come scaldiamo liquidi ed emoderivati, e come proteggiamo il paziente dal freddo in sala?"], "fonti": [{"titolo": "IRC - Cap. 6 Circostanze speciali nella rianimazione (traduzione italiana ERC 2025)", "link": "https://www.ircouncil.it/wp-content/uploads/2026/10/CAPITOLO_6-CIRCOSTANZE-SPECIALI.pdf"}, {"titolo": "The European guideline on management of major bleeding and coagulopathy following trauma: sixth edition (Rossaint 2023, Crit Care)", "link": "https://doi.org/10.1186/s13054-023-04327-7"}, {"titolo": "ETC European Trauma Course Manual v5 (cap. 5 torace, cap. 10 bacino)", "link": "https://www.europeantraumacourse.com/"}, {"titolo": "ATLS Advanced Trauma Life Support, American College of Surgeons (cap. 4 trauma toracico)", "link": "https://www.facs.org/quality-programs/trauma/education/advanced-trauma-life-support/"}]}}'::jsonb)
on conflict (codice) do update set titolo = excluded.titolo, contenuto = excluded.contenuto;
