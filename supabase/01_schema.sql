-- =====================================================================
-- Portfolio infermieristico PS FP - schema database e permessi (RLS)
-- Da incollare in Supabase > SQL Editor > New query > Run
-- Lo script si puo' rieseguire: non cancella dati esistenti.
-- =====================================================================

-- ---------- Tipi ----------
do $$ begin
  create type ruolo_utente as enum ('infermiere', 'referente', 'coordinatore');
exception when duplicate_object then null; end $$;

-- ---------- Avatar animali ----------
-- Elenco degli avatar disponibili (deve coincidere con avatars.js)
create or replace function public.avatar_validi() returns text[]
language sql immutable as $$
  -- 24 animali x 5 versioni (base + occhiali, fiocco, cuffietta, stetoscopio) = 120
  select array_agg(b || v order by ob, ov) from
    unnest(array[
      'gatto-rosso','gatto-nero','gatto-grigio','gatto-siamese','gatto-bianco','gatto-tricolore',
      'cane-beagle','cane-dalmata','cane-golden','cane-carlino','cane-husky',
      'orso','orso-polare','panda','koala','giraffa','leone','pantera','tigre',
      'elefante','volpe','coniglio','scimmia','pinguino'
    ]) with ordinality as x(b, ob),
    unnest(array['', '--occhiali', '--fiocco', '--cuffietta', '--stetoscopio']) with ordinality as y(v, ov);
$$;

-- Avatar casuale, preferendo quelli non ancora usati
create or replace function public.avatar_casuale() returns text
language plpgsql volatile security definer set search_path = public as $$
declare v text;
begin
  if to_regclass('public.profili') is not null then
    select a into v from unnest(public.avatar_validi()) a
      where not exists (select 1 from public.profili p where p.avatar = a)
      order by random() limit 1;
  end if;
  return coalesce(v, (public.avatar_validi())[1 + floor(random() * array_length(public.avatar_validi(), 1))::int]);
end $$;

-- Aggiornamento da versioni precedenti: "matricola" diventa "codice"
do $$ begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'profili' and column_name = 'matricola') then
    alter table public.profili rename column matricola to codice;
  end if;
end $$;

-- ---------- Profili (uno per ogni utente) ----------
create table if not exists public.profili (
  id                      uuid primary key references auth.users(id) on delete cascade,
  codice               text not null unique,
  cognome                 text not null,
  nome                    text not null,
  ruolo                   ruolo_utente not null default 'infermiere',
  attivo                  boolean not null default true,
  deve_cambiare_password  boolean not null default false,
  creato_il               timestamptz not null default now()
);
alter table public.profili add column if not exists avatar text not null default public.avatar_casuale();
-- Consenso a mostrare la propria icona (mai il nome) nel riepilogo dei colleghi: spento di base
alter table public.profili add column if not exists mostra_avatar boolean not null default false;

-- I doppioni sono ammessi (scelta utente 16/12): il catalogo e' abbastanza ampio perche' ognuno ne abbia uno suo
drop index if exists public.profili_avatar_unico;

-- Il cambio password e' facoltativo (scelta dell'utente, 16/12/2026)
alter table public.profili alter column deve_cambiare_password set default false;

-- ---------- Catalogo corsi ----------
create table if not exists public.corsi (
  id             serial primary key,
  nome           text not null unique,
  validita_anni  int,              -- null = non scade
  ordine         int not null default 100,
  e_jolly        boolean not null default false  -- voce "Altro" con descrizione libera
);

insert into public.corsi (nome, validita_anni, ordine, e_jolly) values
  ('ALS', 2, 10, false),
  ('ILS', 2, 20, false),
  ('Master coordinamento', null, 30, false),
  ('Master Area Critica', null, 40, false),
  ('Corso perfezionamento ecografico', null, 50, false),
  ('Istruttore IRC BLSD', null, 60, false),
  ('Istruttore Triage Regione Lombardia', null, 70, false),
  ('ATLS', 4, 22, false),
  ('ATCN', 4, 24, false),
  ('Master Pronto Soccorso', null, 45, false),
  ('Istruttore IRC ALS', null, 65, false),
  ('Trauma Bay', null, 26, false),
  ('Master in Ecografia', null, 52, false),
  ('Istruttore scuola ecografica infermieristica', null, 75, false),
  ('Altro', null, 999, true)
on conflict (nome) do nothing;

-- Indicazione da mostrare nel campo Note (e note obbligatorie per quei corsi)
alter table public.corsi add column if not exists nota_guida text;
update public.corsi set nota_guida = 'Specifica l''ambito ecografico' where nome = 'Master in Ecografia';
update public.corsi set nota_guida = 'Indica la Società scientifica' where nome = 'Istruttore scuola ecografica infermieristica';

-- ---------- Attestati (piu' righe per ogni infermiere) ----------
create table if not exists public.attestati (
  id                bigint generated always as identity primary key,
  utente_id         uuid not null references public.profili(id) on delete cascade,
  corso_id          int  not null references public.corsi(id),
  descrizione_altro text,
  anno              int  not null check (anno between 1970 and 2100),
  ente              text,
  data_scadenza     date,
  note              text,
  creato_il         timestamptz not null default now(),
  aggiornato_il     timestamptz not null default now()
);
create index if not exists attestati_utente_idx on public.attestati(utente_id);

-- La voce "Altro" richiede una descrizione
create or replace function public.controlla_attestato() returns trigger
language plpgsql as $$
begin
  if (select e_jolly from public.corsi where id = new.corso_id)
     and coalesce(trim(new.descrizione_altro), '') = '' then
    raise exception 'Per la voce "Altro" indica il nome del corso';
  end if;
  if (select nota_guida from public.corsi where id = new.corso_id) is not null
     and coalesce(trim(new.note), '') = '' then
    raise exception 'Per questo corso compila le note: %', (select nota_guida from public.corsi where id = new.corso_id);
  end if;
  new.aggiornato_il := now();
  return new;
end $$;

drop trigger if exists trg_controlla_attestato on public.attestati;
create trigger trg_controlla_attestato
  before insert or update on public.attestati
  for each row execute function public.controlla_attestato();

-- ---------- Funzioni di supporto ----------
-- Vero se l'utente collegato e' referente o coordinatore
create or replace function public.e_responsabile() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profili
    where id = auth.uid() and attivo and ruolo in ('referente', 'coordinatore')
  );
$$;

-- Ruolo dell'utente collegato (null se non attivo)
create or replace function public.mio_ruolo() returns ruolo_utente
language sql stable security definer set search_path = public as $$
  select ruolo from public.profili where id = auth.uid() and attivo;
$$;

-- Ruolo di una persona qualsiasi (usato dai permessi)
create or replace function public.ruolo_di(p_id uuid) returns ruolo_utente
language sql stable security definer set search_path = public as $$
  select ruolo from public.profili where id = p_id;
$$;

-- Gerarchia di visibilita':
--   coordinatore -> vede tutti
--   referente    -> vede se stesso e tutti gli infermieri (non altri referenti ne' il coordinatore)
--   infermiere   -> vede solo se stesso
create or replace function public.puo_vedere(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_id = auth.uid()
      or public.mio_ruolo() = 'coordinatore'
      or (public.mio_ruolo() = 'referente' and public.ruolo_di(p_id) = 'infermiere');
$$;

-- Chiamata dall'app dopo il cambio password al primo accesso
create or replace function public.password_cambiata() returns void
language sql security definer set search_path = public as $$
  update public.profili set deve_cambiare_password = false where id = auth.uid();
$$;

-- Ognuno puo' cambiare solo il proprio avatar
create or replace function public.imposta_avatar(p_avatar text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (p_avatar = any(public.avatar_validi())) then
    raise exception 'Avatar non valido';
  end if;
  update public.profili set avatar = p_avatar where id = auth.uid();
end $$;

-- Animali gia' scelti da altri (senza dire da chi): la griglia li segnala, ma si possono scegliere
create or replace function public.avatar_occupati() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(avatar), '{}') from public.profili
  where id <> auth.uid() and public.mio_ruolo() is not null;
$$;

-- Ognuno decide se mostrare la propria icona ai colleghi
create or replace function public.imposta_mostra_avatar(p_mostra boolean) returns void
language sql security definer set search_path = public as $$
  update public.profili set mostra_avatar = coalesce(p_mostra, false) where id = auth.uid();
$$;

-- Crea il profilo quando l'amministratore crea un utente (script di importazione).
-- Il ruolo arriva da app_metadata, che solo l'amministratore puo' impostare.
create or replace function public.nuovo_utente() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profili (id, codice, cognome, nome, ruolo)
  values (
    new.id,
    coalesce(new.raw_app_meta_data->>'codice', new.raw_app_meta_data->>'matricola', split_part(new.email, '@', 1)),
    coalesce(new.raw_app_meta_data->>'cognome', ''),
    coalesce(new.raw_app_meta_data->>'nome', ''),
    coalesce((new.raw_app_meta_data->>'ruolo')::ruolo_utente, 'infermiere')
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists trg_nuovo_utente on auth.users;
create trigger trg_nuovo_utente
  after insert on auth.users
  for each row execute function public.nuovo_utente();

-- ---------- Permessi (Row Level Security) ----------
alter table public.profili   enable row level security;
alter table public.corsi     enable row level security;
alter table public.attestati enable row level security;

-- Profili: secondo la gerarchia (vedi puo_vedere).
-- Nessuno puo' modificare il proprio profilo dall'app (niente cambio ruolo).
drop policy if exists profili_lettura on public.profili;
create policy profili_lettura on public.profili for select to authenticated
  using (public.puo_vedere(id));

-- Catalogo corsi: leggibile da tutti gli utenti collegati
drop policy if exists corsi_lettura on public.corsi;
create policy corsi_lettura on public.corsi for select to authenticated using (true);

-- Attestati: lettura secondo la gerarchia (vedi puo_vedere)
drop policy if exists attestati_lettura on public.attestati;
create policy attestati_lettura on public.attestati for select to authenticated
  using (public.puo_vedere(utente_id));

-- Attestati: ognuno inserisce, modifica e cancella solo i propri
drop policy if exists attestati_inserimento on public.attestati;
create policy attestati_inserimento on public.attestati for insert to authenticated
  with check (utente_id = auth.uid());

drop policy if exists attestati_modifica on public.attestati;
create policy attestati_modifica on public.attestati for update to authenticated
  using (utente_id = auth.uid()) with check (utente_id = auth.uid());

drop policy if exists attestati_cancellazione on public.attestati;
create policy attestati_cancellazione on public.attestati for delete to authenticated
  using (utente_id = auth.uid());

-- Gli utenti anonimi (non collegati) non vedono nulla
revoke all on public.profili, public.corsi, public.attestati from anon;
revoke insert, update, delete on public.profili, public.corsi from authenticated;
grant select on public.profili, public.corsi to authenticated;
grant select, insert, update, delete on public.attestati to authenticated;
revoke execute on function public.password_cambiata() from public, anon;
grant execute on function public.password_cambiata() to authenticated;
revoke execute on function public.imposta_avatar(text) from public, anon;
grant execute on function public.imposta_avatar(text) to authenticated;
revoke execute on function public.avatar_occupati() from public, anon;
grant execute on function public.avatar_occupati() to authenticated;
revoke execute on function public.imposta_mostra_avatar(boolean) from public, anon;
grant execute on function public.imposta_mostra_avatar(boolean) to authenticated;
revoke execute on function public.avatar_casuale() from public, anon, authenticated;

-- ---------- Riepilogo anonimo (per tutti, anche gli infermieri) ----------
-- Restituisce per ogni corso solo l'icona (avatar) e lo stato di chi lo ha:
-- niente nomi, codici, anni o date. Ordine casuale per non rivelare chi e' chi.
create or replace function public.riepilogo_anonimo() returns json
language sql stable security definer set search_path = public as $$
  -- Numeri aggregati per corso + le sole icone di chi ha acconsentito (mostra_avatar).
  -- Nessun nome, codice, data o descrizione.
  with attivi as (select id, avatar, mostra_avatar from public.profili where attivo),
  ultimi as (
    select distinct on (a.utente_id, a.corso_id) a.utente_id, a.corso_id, a.data_scadenza
    from public.attestati a join public.corsi c on c.id = a.corso_id
    where not c.e_jolly and a.utente_id in (select id from attivi)
    order by a.utente_id, a.corso_id, a.anno desc, a.data_scadenza desc nulls last
  ),
  conteggi as (
    select u.corso_id,
      count(*) as n,
      count(*) filter (where u.data_scadenza < current_date) as scaduti,
      count(*) filter (where u.data_scadenza >= current_date and u.data_scadenza <= current_date + 90) as in_scadenza,
      coalesce(json_agg(p.avatar order by random()) filter (where p.mostra_avatar), '[]'::json) as icone
    from ultimi u join attivi p on p.id = u.utente_id group by u.corso_id
  ),
  altri as (
    select distinct a.utente_id from public.attestati a join public.corsi c on c.id = a.corso_id and c.e_jolly
    where a.utente_id in (select id from attivi)
  )
  select json_build_object(
    'totale', (select count(*) from attivi),
    'corsi', coalesce((select json_agg(json_build_object('corso_id', corso_id, 'n', n,
                 'scaduti', scaduti, 'in_scadenza', in_scadenza, 'icone', icone)) from conteggi), '[]'::json),
    'altri', (select count(*) from public.attestati a join public.corsi c on c.id = a.corso_id and c.e_jolly
              where a.utente_id in (select id from attivi)),
    'altri_persone', (select count(*) from altri),
    'altri_icone', coalesce((select json_agg(p.avatar order by random()) from altri x join attivi p on p.id = x.utente_id
                             where p.mostra_avatar), '[]'::json))
  where public.mio_ruolo() is not null;
$$;
revoke execute on function public.riepilogo_anonimo() from public, anon;
grant execute on function public.riepilogo_anonimo() to authenticated;

-- ---------- Biblioteca (documenti e link da consultare) ----------
-- Leggono tutti gli utenti attivi; aggiungono ed eliminano coordinatore e referenti.
create table if not exists public.biblioteca (
  id           bigserial primary key,
  titolo       text not null check (length(trim(titolo)) > 0),
  categoria    text not null default 'Generale',
  descrizione  text,
  tipo         text not null check (tipo in ('file', 'link')),
  url          text check (url is null or url ~* '^https?://'),
  percorso     text,             -- percorso del file nello spazio "biblioteca"
  nome_file    text,
  creato_da    uuid references public.profili(id) on delete set null default auth.uid(),
  creato_il    timestamptz not null default now(),
  check ((tipo = 'link' and url is not null) or (tipo = 'file' and percorso is not null))
);
alter table public.biblioteca enable row level security;
drop policy if exists biblioteca_lettura on public.biblioteca;
create policy biblioteca_lettura on public.biblioteca for select to authenticated
  using (public.mio_ruolo() is not null);
drop policy if exists biblioteca_gestione on public.biblioteca;
create policy biblioteca_gestione on public.biblioteca for all to authenticated
  using (public.e_responsabile()) with check (public.e_responsabile());
revoke all on public.biblioteca from anon;
grant select, insert, update, delete on public.biblioteca to authenticated;
grant usage on sequence public.biblioteca_id_seq to authenticated;

-- Consigli ("mi piace") sui documenti: uno per persona per voce.
-- Ognuno vede solo i propri; i totali arrivano dalla funzione conteggio_consigli (senza nomi).
create table if not exists public.biblioteca_consigli (
  voce_id    bigint not null references public.biblioteca(id) on delete cascade,
  utente_id  uuid not null references public.profili(id) on delete cascade default auth.uid(),
  creato_il  timestamptz not null default now(),
  primary key (voce_id, utente_id)
);
alter table public.biblioteca_consigli enable row level security;
drop policy if exists consigli_miei_lettura on public.biblioteca_consigli;
create policy consigli_miei_lettura on public.biblioteca_consigli for select to authenticated
  using (utente_id = auth.uid());
drop policy if exists consigli_miei_inserimento on public.biblioteca_consigli;
create policy consigli_miei_inserimento on public.biblioteca_consigli for insert to authenticated
  with check (utente_id = auth.uid() and public.mio_ruolo() is not null);
drop policy if exists consigli_miei_cancellazione on public.biblioteca_consigli;
create policy consigli_miei_cancellazione on public.biblioteca_consigli for delete to authenticated
  using (utente_id = auth.uid());
revoke all on public.biblioteca_consigli from anon;
grant select, insert, delete on public.biblioteca_consigli to authenticated;

create or replace function public.conteggio_consigli() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_object_agg(voce_id, n), '{}'::json)
  from (select voce_id, count(*) as n from public.biblioteca_consigli group by voce_id) t
  where public.mio_ruolo() is not null;
$$;
revoke execute on function public.conteggio_consigli() from public, anon;
grant execute on function public.conteggio_consigli() to authenticated;

-- Spazio file privato (massimo 25 MB per file); i file si aprono con link temporanei
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('biblioteca', 'biblioteca', false, 26214400)
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

    execute 'drop policy if exists biblioteca_file_lettura on storage.objects';
    execute $p$create policy biblioteca_file_lettura on storage.objects for select to authenticated
      using (bucket_id = 'biblioteca' and public.mio_ruolo() is not null)$p$;
    execute 'drop policy if exists biblioteca_file_carica on storage.objects';
    execute $p$create policy biblioteca_file_carica on storage.objects for insert to authenticated
      with check (bucket_id = 'biblioteca' and public.e_responsabile())$p$;
    execute 'drop policy if exists biblioteca_file_elimina on storage.objects';
    execute $p$create policy biblioteca_file_elimina on storage.objects for delete to authenticated
      using (bucket_id = 'biblioteca' and public.e_responsabile())$p$;
  end if;
end $$;

-- ---------- Importazione personale dallo SQL Editor ----------
-- Crea un account (email fittizia codice@portfolio.local) e il relativo profilo.
-- Utilizzabile solo dall'amministratore nello SQL Editor, non dall'app.
create extension if not exists pgcrypto with schema extensions;

create or replace function public.crea_utente(
  p_codice text, p_cognome text, p_nome text, p_ruolo text, p_password text
) returns text
language plpgsql security definer set search_path = public, extensions, auth as $$
declare
  v_id uuid := gen_random_uuid();
  v_email text := lower(trim(p_codice)) || '@portfolio.local';
  v_ruolo text := coalesce(nullif(lower(trim(p_ruolo)), ''), 'infermiere');
begin
  if coalesce(trim(p_codice), '') = '' then return 'SCARTATO: codice mancante'; end if;
  if length(coalesce(p_password, '')) < 3 then return 'SCARTATO ' || p_codice || ': password sotto i 3 caratteri'; end if;
  if v_ruolo not in ('infermiere', 'referente', 'coordinatore') then return 'SCARTATO ' || p_codice || ': ruolo non valido'; end if;
  if exists (select 1 from auth.users where email = v_email) then return 'GIA PRESENTE ' || p_codice; end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    crypt(p_password, gen_salt('bf')), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'),
                       'codice', trim(p_codice), 'cognome', trim(p_cognome), 'nome', trim(p_nome), 'ruolo', v_ruolo),
    '{}'::jsonb, now(), now(), '', '', '', ''
  );
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
          'email', now(), now(), now());
  return 'CREATO ' || p_codice || ' ' || p_cognome || ' ' || p_nome || ' (' || v_ruolo || ')';
end $$;
revoke execute on function public.crea_utente(text, text, text, text, text) from public, anon, authenticated;
