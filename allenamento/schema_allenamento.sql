-- =====================================================================
-- Allenamento: sfida personale (Riconosci il ritmo, Sopravvivenza, Livelli per area) e premi.
-- Rieseguibile: si incolla tutto nel SQL Editor di Supabase e si preme Run.
-- Non cancella partite, risposte esatte, livelli, premi o scelte gia' salvati.
-- File generato da allenamento/genera.py (schema in allenamento/schema_allenamento.sql).
--
-- Regole (tutte controllate qui nel database, non nell'app):
--  * chi vede la sezione lo decide allen_impostazioni.aperto_a
--    (all'inizio: solo coordinatore e referenti; il coordinatore puo' aprirla a tutti);
--  * la risposta giusta di una domanda o di un tracciato arriva SOLO dopo aver risposto
--    (le opzioni si mescolano qui; le tabelle non si leggono direttamente);
--  * nessun limite di tempo; una partita si interrompe e si riprende quando si vuole;
--  * Sopravvivenza: si parte con 1 vita, ogni errore ne toglie una, ogni 25 esatte di fila se ne guadagna una (massimo 3);
--  * Livelli: 10 domande, superato con almeno 8 esatte; il livello dopo si apre solo superato quello prima;
--  * premi solo estetici e privati: non si perdono, niente classifiche; ognuno vede solo i propri numeri;
--  * per i Gradi la stessa domanda nello stesso giorno conta una volta.
-- =====================================================================

create table if not exists public.allen_impostazioni (
  id        int primary key default 1 check (id = 1),
  aperto_a  ruolo_utente[] not null default '{coordinatore,referente}'
);
insert into public.allen_impostazioni (id) values (1) on conflict do nothing;

-- Schede dei ritmi (il testo completo sta in allenamento/schede.json; qui servono nome e distrattori)
create table if not exists public.allen_schede (
  codice      text primary key,
  nome        text not null,
  gruppo      text not null,
  difficolta  int not null check (difficolta between 1 and 3),
  simili      text[] not null
);

-- Domande e tracciati. contenuto: per le domande anche le soluzioni, per i ritmi il file e la scheda.
create table if not exists public.allen_voci (
  id          text primary key,
  tipo        text not null check (tipo in ('domanda', 'ritmo')),
  area        text check (area in ('ALS', 'SCA', 'TRAUMA', 'RITMI')),   -- null: solo Sopravvivenza
  difficolta  int not null check (difficolta between 1 and 3),
  contenuto   jsonb not null,
  attiva      boolean not null default true
);

create table if not exists public.allen_partite (
  id                bigint generated always as identity primary key,
  utente_id         uuid not null references public.profili(id) on delete cascade,
  modalita          text not null check (modalita in ('ritmo', 'sopravvivenza', 'livello')),
  area              text check (area in ('ALS', 'SCA', 'TRAUMA', 'RITMI')),
  livello           int check (livello between 1 and 3),
  stato             text not null default 'in_corso' check (stato in ('in_corso', 'finita', 'abbandonata')),
  vite              int,
  punti             int not null default 0,
  risposte          int not null default 0,
  serie             int not null default 0,
  fatte             text[] not null default '{}',
  corrente          text references public.allen_voci(id) on delete set null,
  corrente_opzioni  jsonb,
  corrente_giusta   int,
  risposto          boolean not null default false,
  superato          boolean,
  creato            timestamptz not null default now(),
  aggiornato        timestamptz not null default now(),
  finito            timestamptz
);
create index if not exists allen_partite_utente on public.allen_partite (utente_id, modalita, stato);

-- Risposte esatte: una per voce e per giorno (servono per Gradi e tracciati riconosciuti)
create table if not exists public.allen_esatte (
  utente_id  uuid not null references public.profili(id) on delete cascade,
  voce_id    text not null references public.allen_voci(id) on delete cascade,
  giorno     date not null default ((now() at time zone 'Europe/Rome')::date),
  primary key (utente_id, voce_id, giorno)
);

create table if not exists public.allen_livelli (
  utente_id  uuid not null references public.profili(id) on delete cascade,
  area       text not null,
  livello    int not null,
  il         timestamptz not null default now(),
  primary key (utente_id, area, livello)
);

create table if not exists public.allen_premi_def (
  id      text primary key,
  stat    text not null,
  soglia  int not null,
  ordine  int not null
);

-- Premi sbloccati: una volta qui non si perdono piu'
create table if not exists public.allen_premi (
  utente_id  uuid not null references public.profili(id) on delete cascade,
  premio     text not null,
  il         timestamptz not null default now(),
  primary key (utente_id, premio)
);

-- Cosa usa ognuno (vuoto = spento). Lo vede solo chi l'ha scelto.
create table if not exists public.allen_scelte (
  utente_id  uuid primary key references public.profili(id) on delete cascade,
  icona      text,
  cornice    text,
  accento    text,
  tema       text
);

alter table public.allen_impostazioni enable row level security;
alter table public.allen_schede enable row level security;
alter table public.allen_voci enable row level security;
alter table public.allen_partite enable row level security;
alter table public.allen_esatte enable row level security;
alter table public.allen_livelli enable row level security;
alter table public.allen_premi_def enable row level security;
alter table public.allen_premi enable row level security;
alter table public.allen_scelte enable row level security;
revoke all on public.allen_impostazioni, public.allen_schede, public.allen_voci, public.allen_partite, public.allen_esatte,
  public.allen_livelli, public.allen_premi_def, public.allen_premi, public.allen_scelte from anon, authenticated;

-- ---------------------------------------------------------------------
-- Funzioni interne
-- ---------------------------------------------------------------------
create or replace function public.allen_visibile() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mio_ruolo() = 'coordinatore'
    or public.mio_ruolo() = any (select unnest(aperto_a) from public.allen_impostazioni where id = 1), false);
$$;

create or replace function public.allen_controlla() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.allen_visibile() then raise exception 'Sezione non disponibile'; end if;
end $$;

-- I numeri personali che sbloccano i premi
create or replace function public.allen_statistiche(p_utente uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with liv as (
    select a.area, coalesce((select max(l.livello) from public.allen_livelli l
      where l.utente_id = p_utente and l.area = a.area), 0) as livello
    from unnest(array['ALS', 'SCA', 'TRAUMA', 'RITMI']) a(area)
  )
  select jsonb_build_object(
    'completati', (select count(*) from public.allen_partite where utente_id = p_utente and stato = 'finita'),
    'esatte', (select count(*) from public.allen_esatte where utente_id = p_utente),
    'tracciati', (select count(*) from public.allen_esatte e join public.allen_voci v on v.id = e.voce_id
                  where e.utente_id = p_utente and v.tipo = 'ritmo'),
    'ritmi_distinti', (select count(distinct v.contenuto->>'scheda') from public.allen_esatte e
                  join public.allen_voci v on v.id = e.voce_id where e.utente_id = p_utente and v.tipo = 'ritmo'),
    'record', (select coalesce(max(punti), 0) from public.allen_partite where utente_id = p_utente and modalita = 'sopravvivenza'),
    'partite_sopravvivenza', (select count(*) from public.allen_partite
                  where utente_id = p_utente and modalita = 'sopravvivenza' and stato = 'finita'),
    'liv_ALS', (select livello from liv where area = 'ALS'),
    'liv_SCA', (select livello from liv where area = 'SCA'),
    'liv_TRAUMA', (select livello from liv where area = 'TRAUMA'),
    'liv_RITMI', (select livello from liv where area = 'RITMI'),
    'liv_tutte', (select min(livello) from liv where area in ('ALS', 'SCA', 'TRAUMA')));
$$;

-- Registra i premi appena raggiunti e restituisce l'elenco completo dell'utente
create or replace function public.allen_aggiorna_premi(p_utente uuid) returns text[]
language plpgsql volatile security definer set search_path = public as $$
declare v_s jsonb;
begin
  v_s := public.allen_statistiche(p_utente);
  insert into public.allen_premi (utente_id, premio)
    select p_utente, d.id from public.allen_premi_def d where coalesce((v_s->>d.stat)::int, 0) >= d.soglia
    on conflict do nothing;
  return coalesce((select array_agg(p.premio order by d.ordine) from public.allen_premi p
    left join public.allen_premi_def d on d.id = p.premio where p.utente_id = p_utente), '{}');
end $$;

-- Sceglie la prossima voce della partita (mai una gia' uscita, finche' ce ne sono)
create or replace function public.allen_scegli_voce(p public.allen_partite) returns text
language plpgsql volatile security definer set search_path = public as $$
declare v_id text; v_diff int[]; v_target int; v_tipo text;
begin
  if p.modalita = 'ritmo' then
    select id into v_id from public.allen_voci
      where attiva and tipo = 'ritmo' and not (id = any (p.fatte)) order by random() limit 1;
    if v_id is null then
      select id into v_id from public.allen_voci where attiva and tipo = 'ritmo' order by random() limit 1;
    end if;
  elsif p.modalita = 'livello' then
    v_diff := case when p.area = 'RITMI' then array[p.livello]
                   when p.livello = 1 then '{1,2}'::int[] when p.livello = 2 then '{2,3}'::int[] else '{3}'::int[] end;
    select id into v_id from public.allen_voci
      where attiva and area = p.area and not (id = any (p.fatte))
      order by (difficolta = any (v_diff)) desc, abs(difficolta - p.livello), random() limit 1;
  else
    -- Sopravvivenza: difficolta' che sale con i punti; circa un tracciato ogni quattro voci
    v_target := case when p.punti < 5 then 1 when p.punti < 15 then 2 else 3 end;
    v_tipo := case when random() < 0.25 then 'ritmo' else 'domanda' end;
    select id into v_id from public.allen_voci
      where attiva and not (id = any (p.fatte))
      order by (tipo = v_tipo) desc, abs(difficolta - v_target), random() limit 1;
    if v_id is null then
      select id into v_id from public.allen_voci where attiva order by abs(difficolta - v_target), random() limit 1;
    end if;
  end if;
  return v_id;
end $$;

-- Opzioni mescolate di una voce e posizione di quella giusta (che resta nel database)
create or replace function public.allen_opzioni(v public.allen_voci, out opzioni jsonb, out giusta int)
language plpgsql volatile security definer set search_path = public as $$
declare v_testi text[]; v_perm int[]; v_codici text[];
begin
  if v.tipo = 'domanda' then
    v_testi := array(select jsonb_array_elements_text(v.contenuto->'opzioni'));
    giusta := (v.contenuto->>'corretta')::int + 1;
  else
    v_codici := array[v.contenuto->>'scheda'] || array(
      select s from public.allen_schede sc, unnest(sc.simili) s
      where sc.codice = v.contenuto->>'scheda' order by random() limit 3);
    v_testi := array(select (select nome from public.allen_schede where codice = c) from unnest(v_codici) with ordinality x(c, n) order by n);
    giusta := 1;
  end if;
  select array_agg(i order by random()) into v_perm from generate_series(1, array_length(v_testi, 1)) i;
  opzioni := (select jsonb_agg(v_testi[v_perm[k]] order by k) from generate_subscripts(v_perm, 1) k);
  giusta := array_position(v_perm, giusta) - 1;
end $$;

-- Stato della partita per l'app, con la voce corrente SENZA soluzione
create or replace function public.allen_vista(p public.allen_partite) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'modalita', p.modalita, 'area', p.area, 'livello', p.livello, 'stato', p.stato,
    'vite', p.vite, 'punti', p.punti, 'risposte', p.risposte, 'serie', p.serie, 'superato', p.superato,
    'totale', case when p.modalita in ('ritmo', 'livello') then 10 end,
    'voce', case when p.corrente is not null and not p.risposto and p.stato = 'in_corso' then (
      select jsonb_build_object('tipo', v.tipo, 'opzioni', p.corrente_opzioni,
        'area', v.contenuto->>'area', 'domanda', v.contenuto->>'domanda', 'difficolta', v.difficolta,
        'file', v.contenuto->>'file', 'fc', v.contenuto->'fc', 'contesto', v.contenuto->>'contesto')
      from public.allen_voci v where v.id = p.corrente) end);
$$;

create or replace function public.allen_mia_partita(p_id bigint) returns public.allen_partite
language plpgsql volatile security definer set search_path = public as $$
declare p public.allen_partite;
begin
  perform public.allen_controlla();
  select * into p from public.allen_partite where id = p_id and utente_id = auth.uid() for update;
  if p.id is null then raise exception 'Partita non trovata'; end if;
  return p;
end $$;

-- ---------------------------------------------------------------------
-- Funzioni per l'app
-- ---------------------------------------------------------------------
-- Stato della sezione: visibilita', i miei numeri, livelli, partite in corso, premi e scelte
create or replace function public.allen_stato() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_premi text[];
begin
  if auth.uid() is null or not public.allen_visibile() then
    return jsonb_build_object('visibile', false);
  end if;
  v_premi := public.allen_aggiorna_premi(auth.uid());
  return jsonb_build_object(
    'visibile', true,
    'coordinatore', public.mio_ruolo() = 'coordinatore',
    'aperto_a', (select aperto_a from public.allen_impostazioni where id = 1),
    'statistiche', public.allen_statistiche(auth.uid()),
    'livelli', coalesce((select jsonb_agg(jsonb_build_object('area', area, 'livello', livello, 'il', il))
                 from public.allen_livelli where utente_id = auth.uid()), '[]'::jsonb),
    'in_corso', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'modalita', modalita, 'area', area, 'livello', livello,
                   'vite', vite, 'punti', punti, 'risposte', risposte) order by aggiornato desc)
                 from public.allen_partite where utente_id = auth.uid() and stato = 'in_corso'), '[]'::jsonb),
    'premi', to_jsonb(v_premi),
    'scelte', coalesce((select jsonb_build_object('icona', icona, 'cornice', cornice, 'accento', accento, 'tema', tema)
                 from public.allen_scelte where utente_id = auth.uid()), '{}'::jsonb),
    'voci', (select jsonb_object_agg(k, n) from (select coalesce(area, 'SOPRAVVIVENZA') k, count(*) n
                 from public.allen_voci where attiva group by 1) x));
end $$;

-- Nuova partita. Una sola in corso per modalita': quella vecchia viene chiusa come abbandonata.
create or replace function public.allen_inizia(p_modalita text, p_area text default null, p_livello int default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare p public.allen_partite; v_o record;
begin
  perform public.allen_controlla();
  if p_modalita not in ('ritmo', 'sopravvivenza', 'livello') then raise exception 'Modalita'' non valida'; end if;
  if p_modalita = 'livello' then
    if p_area not in ('ALS', 'SCA', 'TRAUMA', 'RITMI') or p_livello not between 1 and 3 then raise exception 'Livello non valido'; end if;
    if p_livello > 1 and not exists (select 1 from public.allen_livelli
        where utente_id = auth.uid() and area = p_area and livello = p_livello - 1) then
      raise exception 'Prima va superato il livello %', p_livello - 1;
    end if;
  else
    p_area := null; p_livello := null;
  end if;
  update public.allen_partite set stato = 'abbandonata', finito = now(), aggiornato = now()
    where utente_id = auth.uid() and modalita = p_modalita and stato = 'in_corso';
  insert into public.allen_partite (utente_id, modalita, area, livello, vite)
    values (auth.uid(), p_modalita, p_area, p_livello, case when p_modalita = 'sopravvivenza' then 1 end)
    returning * into p;
  p.corrente := public.allen_scegli_voce(p);
  select * into v_o from public.allen_opzioni((select v from public.allen_voci v where v.id = p.corrente));
  update public.allen_partite set corrente = p.corrente, corrente_opzioni = v_o.opzioni, corrente_giusta = v_o.giusta, risposto = false
    where id = p.id returning * into p;
  return public.allen_vista(p);
end $$;

-- Riprende una partita: se la voce corrente ha gia' la risposta passa alla prossima
create or replace function public.allen_prossima(p_partita bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare p public.allen_partite; v_o record;
begin
  p := public.allen_mia_partita(p_partita);
  if p.stato = 'in_corso' and (p.corrente is null or p.risposto) then
    p.corrente := public.allen_scegli_voce(p);
    select * into v_o from public.allen_opzioni((select v from public.allen_voci v where v.id = p.corrente));
    update public.allen_partite set corrente = p.corrente, corrente_opzioni = v_o.opzioni, corrente_giusta = v_o.giusta,
      risposto = false, aggiornato = now()
      where id = p.id returning * into p;
  end if;
  return public.allen_vista(p);
end $$;

-- Risposta: esito, spiegazione o scheda del ritmo, stato della partita ed eventuali premi nuovi
create or replace function public.allen_rispondi(p_partita bigint, p_scelta int) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare p public.allen_partite; v public.allen_voci; v_ok boolean; v_prima text[]; v_dopo text[];
  v_record_prima int; v_vita boolean := false; v_fine boolean := false;
begin
  p := public.allen_mia_partita(p_partita);
  if p.stato <> 'in_corso' then raise exception 'La partita e'' gia'' finita'; end if;
  if p.corrente is null or p.risposto then raise exception 'Nessuna domanda in attesa di risposta'; end if;
  if p_scelta is null or p_scelta < 0 or p_scelta >= jsonb_array_length(p.corrente_opzioni) then raise exception 'Scelta non valida'; end if;
  select * into v from public.allen_voci where id = p.corrente;
  v_prima := coalesce((select array_agg(premio) from public.allen_premi where utente_id = auth.uid()), '{}');
  v_record_prima := (select coalesce(max(punti), 0) from public.allen_partite
    where utente_id = auth.uid() and modalita = 'sopravvivenza' and id <> p.id);
  v_ok := p_scelta = p.corrente_giusta;

  p.risposte := p.risposte + 1;
  p.fatte := p.fatte || p.corrente;
  if v_ok then
    p.punti := p.punti + 1;
    p.serie := p.serie + 1;
    insert into public.allen_esatte (utente_id, voce_id) values (auth.uid(), v.id) on conflict do nothing;
    if p.modalita = 'sopravvivenza' and p.serie % 25 = 0 and p.vite < 3 then p.vite := p.vite + 1; v_vita := true; end if;
  else
    p.serie := 0;
    if p.modalita = 'sopravvivenza' then p.vite := p.vite - 1; end if;
  end if;
  v_fine := (p.modalita = 'sopravvivenza' and p.vite <= 0) or (p.modalita <> 'sopravvivenza' and p.risposte >= 10);
  if v_fine and p.modalita = 'livello' then
    p.superato := p.punti >= 8;
    if p.superato then
      insert into public.allen_livelli (utente_id, area, livello) values (auth.uid(), p.area, p.livello) on conflict do nothing;
    end if;
  end if;
  update public.allen_partite set risposte = p.risposte, fatte = p.fatte, punti = p.punti, serie = p.serie, vite = p.vite,
    risposto = true, superato = p.superato, aggiornato = now(),
    stato = case when v_fine then 'finita' else 'in_corso' end, finito = case when v_fine then now() end
    where id = p.id returning * into p;
  v_dopo := public.allen_aggiorna_premi(auth.uid());

  return jsonb_build_object(
    'corretta', v_ok, 'scelta', p_scelta, 'giusta', p.corrente_giusta, 'tipo', v.tipo,
    'spiegazione', v.contenuto->>'spiegazione', 'fonte', v.contenuto->>'fonte', 'link', v.contenuto->>'link',
    'scheda', v.contenuto->>'scheda', 'ritmo', v.contenuto->>'ritmo', 'misure', v.contenuto->>'misure',
    'origine', v.contenuto->>'origine', 'nota', v.contenuto->>'nota',
    'vita_recuperata', v_vita,
    'record_prima', v_record_prima,
    'nuovo_record', p.modalita = 'sopravvivenza' and p.punti > v_record_prima and v_fine,
    'nuovi_premi', to_jsonb(array(select x from unnest(v_dopo) x where not (x = any (v_prima)))),
    'partita', public.allen_vista(p));
end $$;

-- Chiude una partita senza contarla (es. "ricomincia da capo")
create or replace function public.allen_abbandona(p_partita bigint) returns void
language plpgsql volatile security definer set search_path = public as $$
declare p public.allen_partite;
begin
  p := public.allen_mia_partita(p_partita);
  if p.stato = 'in_corso' then
    update public.allen_partite set stato = 'abbandonata', finito = now(), aggiornato = now() where id = p.id;
  end if;
end $$;

-- Usa (o spegne con valore vuoto) un premio: icona, cornice, accento o tema. Solo premi gia' sbloccati.
create or replace function public.allen_scegli(p_tipo text, p_valore text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_val text := nullif(trim(coalesce(p_valore, '')), ''); v_premi text[];
begin
  perform public.allen_controlla();
  v_premi := public.allen_aggiorna_premi(auth.uid());
  if p_tipo not in ('icona', 'cornice', 'accento', 'tema') then raise exception 'Scelta non valida'; end if;
  if v_val is not null then
    if p_tipo = 'icona' and not ((v_val like 'strumento:%' or v_val like 'grado:%') and v_val = any (v_premi)) then
      raise exception 'Icona non ancora sbloccata';
    elsif p_tipo = 'cornice' and not (v_val like 'cornice:%' and v_val = any (v_premi)) then
      raise exception 'Cornice non ancora sbloccata';
    elsif p_tipo = 'tema' and not (v_val like 'tema:%' and v_val = any (v_premi)) then
      raise exception 'Tema non ancora sbloccato';
    elsif p_tipo = 'accento' and not (v_val in ('verde-sala', 'indaco', 'prugna', 'ambra', 'grafite') and 'accenti' = any (v_premi)) then
      raise exception 'Colori non ancora sbloccati';
    end if;
  end if;
  insert into public.allen_scelte (utente_id) values (auth.uid()) on conflict do nothing;
  update public.allen_scelte set
    icona = case when p_tipo = 'icona' then v_val else icona end,
    cornice = case when p_tipo = 'cornice' then v_val else cornice end,
    accento = case when p_tipo = 'accento' then v_val else accento end,
    tema = case when p_tipo = 'tema' then v_val else tema end
    where utente_id = auth.uid();
  return (select jsonb_build_object('icona', icona, 'cornice', cornice, 'accento', accento, 'tema', tema)
    from public.allen_scelte where utente_id = auth.uid());
end $$;

-- Solo coordinatore: apre la sezione a tutti (vero) o la riporta a coordinatore e referenti (falso)
create or replace function public.allen_apri_a_tutti(p_si boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if public.mio_ruolo() is distinct from 'coordinatore' then raise exception 'Solo il coordinatore'; end if;
  update public.allen_impostazioni
    set aperto_a = case when p_si then '{infermiere,referente,coordinatore}'::ruolo_utente[] else '{coordinatore,referente}'::ruolo_utente[] end
  where id = 1;
end $$;

revoke execute on function public.allen_visibile(), public.allen_controlla(), public.allen_statistiche(uuid),
  public.allen_aggiorna_premi(uuid), public.allen_scegli_voce(public.allen_partite), public.allen_opzioni(public.allen_voci),
  public.allen_vista(public.allen_partite), public.allen_mia_partita(bigint),
  public.allen_stato(), public.allen_inizia(text, text, int), public.allen_prossima(bigint), public.allen_rispondi(bigint, int),
  public.allen_abbandona(bigint), public.allen_scegli(text, text), public.allen_apri_a_tutti(boolean)
  from public, anon, authenticated;
grant execute on function public.allen_stato(), public.allen_inizia(text, text, int), public.allen_prossima(bigint),
  public.allen_rispondi(bigint, int), public.allen_abbandona(bigint), public.allen_scegli(text, text),
  public.allen_apri_a_tutti(boolean)
  to authenticated;
