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
