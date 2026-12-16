-- =====================================================================
-- Portfolio infermieristico PS FP - schema database e permessi (RLS)
-- Da incollare in Supabase > SQL Editor > New query > Run
-- Lo script si puo' rieseguire: non cancella dati esistenti.
-- =====================================================================

-- ---------- Tipi ----------
do $$ begin
  create type ruolo_utente as enum ('infermiere', 'referente', 'coordinatore');
exception when duplicate_object then null; end $$;

-- ---------- Profili (uno per ogni utente) ----------
create table if not exists public.profili (
  id                      uuid primary key references auth.users(id) on delete cascade,
  matricola               text not null unique,
  cognome                 text not null,
  nome                    text not null,
  ruolo                   ruolo_utente not null default 'infermiere',
  attivo                  boolean not null default true,
  deve_cambiare_password  boolean not null default true,
  creato_il               timestamptz not null default now()
);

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
  ('Altro', null, 999, true)
on conflict (nome) do nothing;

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

-- Chiamata dall'app dopo il cambio password al primo accesso
create or replace function public.password_cambiata() returns void
language sql security definer set search_path = public as $$
  update public.profili set deve_cambiare_password = false where id = auth.uid();
$$;

-- Crea il profilo quando l'amministratore crea un utente (script di importazione).
-- Il ruolo arriva da app_metadata, che solo l'amministratore puo' impostare.
create or replace function public.nuovo_utente() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profili (id, matricola, cognome, nome, ruolo)
  values (
    new.id,
    coalesce(new.raw_app_meta_data->>'matricola', split_part(new.email, '@', 1)),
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

-- Profili: ognuno vede il proprio; referenti e coordinatori vedono tutti.
-- Nessuno puo' modificare il proprio profilo dall'app (niente cambio ruolo).
drop policy if exists profili_lettura on public.profili;
create policy profili_lettura on public.profili for select to authenticated
  using (id = auth.uid() or public.e_responsabile());

-- Catalogo corsi: leggibile da tutti gli utenti collegati
drop policy if exists corsi_lettura on public.corsi;
create policy corsi_lettura on public.corsi for select to authenticated using (true);

-- Attestati: lettura propri o tutti per i responsabili
drop policy if exists attestati_lettura on public.attestati;
create policy attestati_lettura on public.attestati for select to authenticated
  using (utente_id = auth.uid() or public.e_responsabile());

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
grant execute on function public.password_cambiata() to authenticated;
revoke execute on function public.password_cambiata() from anon;
