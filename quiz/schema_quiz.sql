-- =====================================================================
-- Quiz del giorno (linee guida ERC 2025 / IRC)
-- FILE GENERATO da quiz/genera_sql.py: modificare quiz/schema_quiz.sql e quiz/domande.py.
-- Rieseguibile: si incolla tutto nel SQL Editor di Supabase e si preme Run.
--
-- Regole:
--  * una domanda al giorno, uguale per tutti, a rotazione tra le domande APPROVATE;
--  * si risponde una sola volta; dopo la risposta compaiono soluzione, spiegazione e fonte;
--  * le tabelle non si leggono direttamente (soluzioni nascoste): solo tramite le funzioni;
--  * chi vede il quiz lo decide quiz_impostazioni.aperto_a (in prova: solo coordinatore);
--  * il coordinatore rivede e approva le domande dalla scheda "Quiz del giorno".
-- =====================================================================

create table if not exists public.quiz_domande (
  id           int primary key,
  area         text not null,
  domanda      text not null,
  opzioni      jsonb not null check (jsonb_typeof(opzioni) = 'array' and jsonb_array_length(opzioni) between 2 and 6),
  corretta     smallint not null,
  spiegazione  text not null,
  fonte        text not null,
  link         text,
  approvata    boolean not null default false,
  check (corretta >= 0 and corretta < jsonb_array_length(opzioni))
);

create table if not exists public.quiz_impostazioni (
  id           int primary key default 1 check (id = 1),
  data_inizio  date not null default ((now() at time zone 'Europe/Rome')::date),
  aperto_a     ruolo_utente[] not null default '{coordinatore}'
);
insert into public.quiz_impostazioni (id) values (1) on conflict (id) do nothing;

create table if not exists public.quiz_risposte (
  utente_id   uuid not null references public.profili(id) on delete cascade,
  giorno      date not null,
  domanda_id  int not null references public.quiz_domande(id) on delete cascade,
  scelta      smallint not null,
  esatta      boolean not null,
  creato      timestamptz not null default now(),
  primary key (utente_id, giorno)
);

-- Nessun accesso diretto: solo le funzioni qui sotto (security definer)
alter table public.quiz_domande enable row level security;
alter table public.quiz_impostazioni enable row level security;
alter table public.quiz_risposte enable row level security;
revoke all on public.quiz_domande, public.quiz_impostazioni, public.quiz_risposte from anon, authenticated;

-- Oggi, ora italiana
create or replace function public.quiz_oggi_data() returns date
language sql stable as $$ select (now() at time zone 'Europe/Rome')::date $$;

-- L'utente collegato puo' usare il quiz? (il coordinatore sempre, per la revisione)
create or replace function public.quiz_visibile() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mio_ruolo() = 'coordinatore'
    or public.mio_ruolo() = any (select unnest(aperto_a) from public.quiz_impostazioni where id = 1), false);
$$;

-- Domanda di un certo giorno: rotazione tra le approvate in ordine di numero.
-- Se nessuna e' ancora approvata, il coordinatore (periodo di prova) ruota su tutte.
create or replace function public.quiz_id_del_giorno(p_giorno date) returns int
language plpgsql stable security definer set search_path = public as $$
declare v_inizio date; v_ids int[];
begin
  select data_inizio into v_inizio from public.quiz_impostazioni where id = 1;
  if v_inizio is null or p_giorno < v_inizio then return null; end if;
  select array_agg(id order by id) into v_ids from public.quiz_domande where approvata;
  if v_ids is null and public.mio_ruolo() = 'coordinatore' then
    select array_agg(id order by id) into v_ids from public.quiz_domande;
  end if;
  if v_ids is null then return null; end if;
  return v_ids[1 + ((p_giorno - v_inizio) % array_length(v_ids, 1))];
end $$;

-- Soluzione + spiegazione + quanti colleghi hanno risposto oggi (anonimo)
create or replace function public.quiz_esito(p_id int, p_giorno date, p_scelta int) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'scelta', p_scelta, 'esatta', p_scelta = d.corretta, 'corretta', d.corretta,
    'spiegazione', d.spiegazione, 'fonte', d.fonte, 'link', d.link,
    'colleghi', (select json_build_object('risposte', count(*), 'esatte', count(*) filter (where esatta))
                 from public.quiz_risposte where giorno = p_giorno and domanda_id = p_id))
  from public.quiz_domande d where d.id = p_id;
$$;

-- Stato del quiz di oggi per l'utente collegato
create or replace function public.quiz_oggi() returns json
language plpgsql stable security definer set search_path = public as $$
declare v_oggi date := public.quiz_oggi_data(); v_id int; v_d public.quiz_domande; v_scelta int; v_inizio date;
begin
  if not public.quiz_visibile() then return json_build_object('visibile', false); end if;
  -- se ha gia' risposto oggi, resta quella domanda (anche se nel frattempo ne sono state approvate altre)
  select domanda_id, scelta into v_id, v_scelta from public.quiz_risposte where utente_id = auth.uid() and giorno = v_oggi;
  v_id := coalesce(v_id, public.quiz_id_del_giorno(v_oggi));
  if v_id is null then return json_build_object('visibile', true, 'domanda', null); end if;
  select data_inizio into v_inizio from public.quiz_impostazioni where id = 1;
  select * into v_d from public.quiz_domande where id = v_id;
  return json_build_object(
    'visibile', true, 'giorno', v_oggi, 'numero_giorno', v_oggi - v_inizio + 1,
    'domanda', json_build_object('id', v_d.id, 'area', v_d.area, 'testo', v_d.domanda,
                                 'opzioni', v_d.opzioni, 'approvata', v_d.approvata),
    'risposta', case when v_scelta is null then null else public.quiz_esito(v_id, v_oggi, v_scelta) end,
    'miei', (select json_build_object('risposte', count(*), 'esatte', count(*) filter (where esatta))
             from public.quiz_risposte where utente_id = auth.uid()));
end $$;

-- Risposta alla domanda di oggi (una sola volta)
create or replace function public.quiz_rispondi(p_scelta int) returns json
language plpgsql volatile security definer set search_path = public as $$
declare v_oggi date := public.quiz_oggi_data(); v_id int; v_d public.quiz_domande;
begin
  if not public.quiz_visibile() then raise exception 'Quiz non disponibile'; end if;
  v_id := public.quiz_id_del_giorno(v_oggi);
  if v_id is null then raise exception 'Nessuna domanda oggi'; end if;
  select * into v_d from public.quiz_domande where id = v_id;
  if p_scelta is null or p_scelta < 0 or p_scelta >= jsonb_array_length(v_d.opzioni) then
    raise exception 'Risposta non valida';
  end if;
  insert into public.quiz_risposte (utente_id, giorno, domanda_id, scelta, esatta)
  values (auth.uid(), v_oggi, v_id, p_scelta, p_scelta = v_d.corretta)
  on conflict (utente_id, giorno) do nothing;   -- la prima risposta resta quella valida
  return public.quiz_oggi();
end $$;

-- Le mie risposte passate, con soluzione e spiegazione (per ripassare)
create or replace function public.quiz_storico() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
    'giorno', r.giorno, 'esatta', r.esatta, 'scelta', r.scelta, 'id', d.id, 'area', d.area,
    'testo', d.domanda, 'opzioni', d.opzioni, 'corretta', d.corretta,
    'spiegazione', d.spiegazione, 'fonte', d.fonte, 'link', d.link) order by r.giorno desc), '[]'::json)
  from public.quiz_risposte r join public.quiz_domande d on d.id = r.domanda_id
  where r.utente_id = auth.uid() and public.quiz_visibile();
$$;

-- Solo coordinatore: tutte le domande con soluzione, per la revisione
create or replace function public.quiz_revisione() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if public.mio_ruolo() is distinct from 'coordinatore' then raise exception 'Solo il coordinatore'; end if;
  return (select json_build_object(
    'impostazioni', (select json_build_object('data_inizio', data_inizio, 'aperto_a', aperto_a) from public.quiz_impostazioni where id = 1),
    'domande', coalesce(json_agg(json_build_object(
      'id', d.id, 'area', d.area, 'testo', d.domanda, 'opzioni', d.opzioni, 'corretta', d.corretta,
      'spiegazione', d.spiegazione, 'fonte', d.fonte, 'link', d.link, 'approvata', d.approvata,
      'risposte', (select count(*) from public.quiz_risposte r where r.domanda_id = d.id),
      'esatte', (select count(*) from public.quiz_risposte r where r.domanda_id = d.id and r.esatta))
      order by d.id), '[]'::json))
    from public.quiz_domande d);
end $$;

-- Solo coordinatore: approva / ritira una domanda (p_id null = tutte)
create or replace function public.quiz_approva(p_id int, p_si boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if public.mio_ruolo() is distinct from 'coordinatore' then raise exception 'Solo il coordinatore'; end if;
  update public.quiz_domande set approvata = p_si where p_id is null or id = p_id;
end $$;

revoke execute on function public.quiz_oggi_data(), public.quiz_visibile(), public.quiz_id_del_giorno(date),
  public.quiz_esito(int, date, int), public.quiz_oggi(), public.quiz_rispondi(int), public.quiz_storico(),
  public.quiz_revisione(), public.quiz_approva(int, boolean) from public, anon;
grant execute on function public.quiz_oggi(), public.quiz_rispondi(int), public.quiz_storico(),
  public.quiz_revisione(), public.quiz_approva(int, boolean) to authenticated;

-- Per aprire il quiz a tutti, dopo la revisione (da eseguire a parte):
--   update public.quiz_impostazioni set aperto_a = '{infermiere,referente,coordinatore}';
-- Per far ripartire la rotazione da una data:
--   update public.quiz_impostazioni set data_inizio = '2027-01-07';
