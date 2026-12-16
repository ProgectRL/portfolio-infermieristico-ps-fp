-- =====================================================================
-- Segnalazioni e proposte: messaggi tra ogni utente e il coordinatore
-- Rieseguibile: si incolla tutto nel SQL Editor di Supabase e si preme Run.
-- Non cancella conversazioni ne' messaggi esistenti.
--
-- Regole (tutte controllate qui nel database, non nell'app):
--  * ogni utente apre conversazioni (segnalazione o proposta) indirizzate al coordinatore;
--  * ognuno vede SOLO le proprie conversazioni; il coordinatore le vede tutte e risponde;
--  * i referenti non hanno nessun accesso alle conversazioni degli altri;
--  * le tabelle non si leggono direttamente: solo tramite le funzioni seg_*;
--  * chi vede la sezione lo decide seg_impostazioni.aperto_a (in prova: solo coordinatore).
-- =====================================================================

create table if not exists public.seg_impostazioni (
  id        int primary key default 1 check (id = 1),
  aperto_a  ruolo_utente[] not null default '{coordinatore}'
);
insert into public.seg_impostazioni (id) values (1) on conflict (id) do nothing;

create table if not exists public.seg_conversazioni (
  id          bigint generated always as identity primary key,
  utente_id   uuid not null references public.profili(id) on delete cascade,
  tipo        text not null check (tipo in ('segnalazione', 'proposta')),
  oggetto     text not null check (char_length(oggetto) between 3 and 120),
  stato       text not null default 'aperta' check (stato in ('aperta', 'in_corso', 'chiusa')),
  creato      timestamptz not null default now(),
  aggiornato  timestamptz not null default now()
);
create index if not exists seg_conversazioni_utente on public.seg_conversazioni (utente_id);

create table if not exists public.seg_messaggi (
  id                 bigint generated always as identity primary key,
  conversazione_id   bigint not null references public.seg_conversazioni(id) on delete cascade,
  autore_id          uuid references public.profili(id) on delete set null,
  dal_coordinamento  boolean not null,  -- vero se scritto dal coordinatore (risposta)
  testo              text not null check (char_length(testo) between 1 and 2000),
  letto              boolean not null default false,  -- letto dal destinatario
  creato             timestamptz not null default now()
);
create index if not exists seg_messaggi_conv on public.seg_messaggi (conversazione_id, creato);

-- Nessun accesso diretto: solo le funzioni qui sotto (security definer)
alter table public.seg_impostazioni enable row level security;
alter table public.seg_conversazioni enable row level security;
alter table public.seg_messaggi enable row level security;
revoke all on public.seg_impostazioni, public.seg_conversazioni, public.seg_messaggi from anon, authenticated;

-- L'utente collegato puo' usare la sezione? (il coordinatore sempre)
create or replace function public.seg_visibile() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mio_ruolo() = 'coordinatore'
    or public.mio_ruolo() = any (select unnest(aperto_a) from public.seg_impostazioni where id = 1), false);
$$;

-- Messaggi non letti dall'utente collegato in una conversazione
create or replace function public.seg_non_letti(p_conv bigint) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.seg_messaggi m join public.seg_conversazioni c on c.id = m.conversazione_id
  where m.conversazione_id = p_conv and not m.letto
    and case when c.utente_id = auth.uid() then m.dal_coordinamento
             else public.mio_ruolo() = 'coordinatore' and not m.dal_coordinamento end;
$$;

-- Stato per l'app: mostrare la scheda? quanti messaggi da leggere?
create or replace function public.seg_stato() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'visibile', public.seg_visibile(),
    'coordinatore', public.mio_ruolo() = 'coordinatore',
    'aperto_a', (select aperto_a from public.seg_impostazioni where id = 1),
    'non_letti', case when public.seg_visibile() then
      (select coalesce(sum(public.seg_non_letti(c.id)), 0) from public.seg_conversazioni c
        where c.utente_id = auth.uid() or public.mio_ruolo() = 'coordinatore') else 0 end);
$$;

-- Elenco conversazioni: le proprie (il coordinatore: tutte), le piu' recenti in alto
create or replace function public.seg_elenco() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.seg_visibile() then raise exception 'Sezione non disponibile'; end if;
  return (select coalesce(json_agg(json_build_object(
      'id', c.id, 'tipo', c.tipo, 'oggetto', c.oggetto, 'stato', c.stato, 'creato', c.creato, 'aggiornato', c.aggiornato,
      'mia', c.utente_id = auth.uid(),
      'persona', json_build_object('codice', p.codice, 'cognome', p.cognome, 'nome', p.nome, 'avatar', p.avatar, 'ruolo', p.ruolo),
      'ultimo', (select left(m.testo, 140) from public.seg_messaggi m where m.conversazione_id = c.id order by m.creato desc, m.id desc limit 1),
      'n_messaggi', (select count(*) from public.seg_messaggi m where m.conversazione_id = c.id),
      'non_letti', public.seg_non_letti(c.id))
    order by c.aggiornato desc), '[]'::json)
    from public.seg_conversazioni c join public.profili p on p.id = c.utente_id
    where c.utente_id = auth.uid() or public.mio_ruolo() = 'coordinatore');
end $$;

-- Apre una conversazione (solo propria, o qualsiasi per il coordinatore) e segna come letti i messaggi ricevuti
create or replace function public.seg_conversazione(p_id bigint) returns json
language plpgsql volatile security definer set search_path = public as $$
declare c public.seg_conversazioni;
begin
  if not public.seg_visibile() then raise exception 'Sezione non disponibile'; end if;
  select * into c from public.seg_conversazioni where id = p_id;
  if c.id is null or not (c.utente_id = auth.uid() or public.mio_ruolo() = 'coordinatore') then
    raise exception 'Conversazione non trovata';
  end if;
  update public.seg_messaggi set letto = true
  where conversazione_id = p_id and not letto
    and case when c.utente_id = auth.uid() then dal_coordinamento else not dal_coordinamento end;
  return (select json_build_object(
    'id', c.id, 'tipo', c.tipo, 'oggetto', c.oggetto, 'stato', c.stato, 'creato', c.creato,
    'mia', c.utente_id = auth.uid(),
    'persona', (select json_build_object('codice', p.codice, 'cognome', p.cognome, 'nome', p.nome, 'avatar', p.avatar, 'ruolo', p.ruolo)
                from public.profili p where p.id = c.utente_id),
    'messaggi', (select coalesce(json_agg(json_build_object(
        'id', m.id, 'testo', m.testo, 'creato', m.creato, 'dal_coordinamento', m.dal_coordinamento,
        'mio', m.autore_id = auth.uid(), 'letto', m.letto,
        'autore', coalesce(a.nome || ' ' || a.cognome, 'Utente rimosso'))
      order by m.creato, m.id), '[]'::json)
      from public.seg_messaggi m left join public.profili a on a.id = m.autore_id
      where m.conversazione_id = c.id)));
end $$;

-- Freno contro gli invii a raffica (non vale per il coordinatore)
create or replace function public.seg_controlla_limite() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if public.mio_ruolo() is distinct from 'coordinatore' and (
    select count(*) from public.seg_messaggi where autore_id = auth.uid() and creato > now() - interval '24 hours') >= 30 then
    raise exception 'Hai inviato molti messaggi nelle ultime 24 ore: riprova domani';
  end if;
end $$;

-- Nuova segnalazione o proposta (sempre a nome dell'utente collegato)
create or replace function public.seg_nuova(p_tipo text, p_oggetto text, p_testo text) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare v_id bigint;
begin
  if not public.seg_visibile() then raise exception 'Sezione non disponibile'; end if;
  if p_tipo not in ('segnalazione', 'proposta') then raise exception 'Tipo non valido'; end if;
  if char_length(btrim(coalesce(p_oggetto, ''))) < 3 then raise exception 'Scrivi un oggetto di almeno 3 caratteri'; end if;
  if btrim(coalesce(p_testo, '')) = '' then raise exception 'Scrivi il messaggio'; end if;
  perform public.seg_controlla_limite();
  insert into public.seg_conversazioni (utente_id, tipo, oggetto)
    values (auth.uid(), p_tipo, left(btrim(p_oggetto), 120)) returning id into v_id;
  insert into public.seg_messaggi (conversazione_id, autore_id, dal_coordinamento, testo)
    values (v_id, auth.uid(), false, left(btrim(p_testo), 2000));
  return v_id;
end $$;

-- Scrive in una conversazione: il titolare (riapre se chiusa) o il coordinatore (risposta)
create or replace function public.seg_scrivi(p_id bigint, p_testo text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare c public.seg_conversazioni; v_coord boolean;
begin
  if not public.seg_visibile() then raise exception 'Sezione non disponibile'; end if;
  select * into c from public.seg_conversazioni where id = p_id;
  if c.id is null or not (c.utente_id = auth.uid() or public.mio_ruolo() = 'coordinatore') then
    raise exception 'Conversazione non trovata';
  end if;
  if btrim(coalesce(p_testo, '')) = '' then raise exception 'Scrivi il messaggio'; end if;
  perform public.seg_controlla_limite();
  v_coord := c.utente_id <> auth.uid();  -- il coordinatore che risponde a un altro
  insert into public.seg_messaggi (conversazione_id, autore_id, dal_coordinamento, testo)
    values (p_id, auth.uid(), v_coord, left(btrim(p_testo), 2000));
  -- chi risponde ha letto quello che c'era prima
  update public.seg_messaggi set letto = true
  where conversazione_id = p_id and not letto and dal_coordinamento <> v_coord;
  update public.seg_conversazioni set aggiornato = now(),
    stato = case when v_coord and stato = 'aperta' then 'in_corso'
                 when not v_coord and stato = 'chiusa' then 'aperta' else stato end
  where id = p_id;
end $$;

-- Solo coordinatore: cambia lo stato (aperta / in_corso / chiusa)
create or replace function public.seg_imposta_stato(p_id bigint, p_stato text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if public.mio_ruolo() is distinct from 'coordinatore' then raise exception 'Solo il coordinatore'; end if;
  if p_stato not in ('aperta', 'in_corso', 'chiusa') then raise exception 'Stato non valido'; end if;
  update public.seg_conversazioni set stato = p_stato where id = p_id;
end $$;

-- Solo coordinatore: apre la sezione a tutti (vero) o la rimette in prova (falso)
create or replace function public.seg_apri_a_tutti(p_si boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if public.mio_ruolo() is distinct from 'coordinatore' then raise exception 'Solo il coordinatore'; end if;
  update public.seg_impostazioni
    set aperto_a = case when p_si then '{infermiere,referente,coordinatore}'::ruolo_utente[] else '{coordinatore}'::ruolo_utente[] end
  where id = 1;
end $$;

revoke execute on function public.seg_visibile(), public.seg_non_letti(bigint), public.seg_stato(), public.seg_elenco(),
  public.seg_conversazione(bigint), public.seg_controlla_limite(), public.seg_nuova(text, text, text),
  public.seg_scrivi(bigint, text), public.seg_imposta_stato(bigint, text), public.seg_apri_a_tutti(boolean)
  from public, anon;
revoke execute on function public.seg_non_letti(bigint), public.seg_controlla_limite() from authenticated;
grant execute on function public.seg_stato(), public.seg_elenco(), public.seg_conversazione(bigint),
  public.seg_nuova(text, text, text), public.seg_scrivi(bigint, text), public.seg_imposta_stato(bigint, text),
  public.seg_apri_a_tutti(boolean) to authenticated;
