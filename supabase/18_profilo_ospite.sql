-- =====================================================================
-- 18 - Profilo OSPITE (30/12/2026)
-- Rieseguibile: si incolla tutto nel SQL Editor di Supabase e si preme Run.
-- Non cancella dati e non cambia cosa vedono infermieri, referenti e coordinatore.
--
-- L'ospite e' un esterno al reparto. I permessi sono applicati qui, non solo nell'app:
--  * VEDE: Quiz del giorno, Casi clinici e Allenamento (solo se aperti anche agli infermieri),
--    i LINK della Biblioteca, il proprio profilo,
--    Corsi e convegni in sola lettura e senza l'icona di chi ha inserito l'evento;
--  * NON VEDE: portfolio, panoramica e numeri del reparto, cambi turno, segnalazioni,
--    file caricati in Biblioteca, consigli, icone e risposte dei colleghi;
--  * NON ENTRA nelle statistiche del reparto (totali, percentuali di quiz e casi).
--
-- Come funziona: mio_ruolo() risponde null per l'ospite, quindi tutto cio' che chiede un ruolo
-- e' chiuso; si apre solo quello che nomina e_ospite(). Una sezione nuova nasce chiusa agli ospiti.
--
-- Se si rieseguono 04, 08, 10, 11 o 16, rieseguire poi questo script
-- (altrimenti quelle sezioni restano chiuse agli ospiti: mai aperte per errore).
-- =====================================================================
alter type public.ruolo_utente add value if not exists 'ospite';

-- ---------- Regola di base ----------
create or replace function public.mio_ruolo() returns ruolo_utente
language sql stable security definer set search_path = public as $$
  select ruolo from public.profili where id = auth.uid() and attivo and ruolo::text <> 'ospite';
$$;

create or replace function public.e_ospite() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profili where id = auth.uid() and attivo and ruolo::text = 'ospite');
$$;
revoke execute on function public.e_ospite() from public, anon;
grant execute on function public.e_ospite() to authenticated;

-- ---------- Reparto: l'ospite non conta e non legge ----------
create or replace function public.riepilogo_anonimo() returns json
language sql stable security definer set search_path = public as $$
  -- Numeri aggregati per corso + le sole icone di chi ha acconsentito (mostra_avatar).
  -- Nessun nome, codice, data o descrizione.
  with attivi as (select id, avatar, mostra_avatar from public.profili where attivo and ruolo::text <> 'ospite'),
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

create or replace function public.avatar_occupati() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(avatar), '{}') from public.profili
  where id <> auth.uid() and ruolo::text <> 'ospite' and public.mio_ruolo() is not null;
$$;

-- Un ospite non registra attestati
drop policy if exists attestati_inserimento on public.attestati;
create policy attestati_inserimento on public.attestati for insert to authenticated
  with check (utente_id = auth.uid() and public.mio_ruolo() is not null);

-- ---------- Biblioteca: agli ospiti solo i link; i file caricati restano al reparto ----------
drop policy if exists biblioteca_lettura on public.biblioteca;
create policy biblioteca_lettura on public.biblioteca for select to authenticated
  using (public.mio_ruolo() is not null or (tipo = 'link' and public.e_ospite()));

-- ---------- Quiz, casi clinici, allenamento: aperti all'ospite se aperti agli infermieri ----------
create or replace function public.quiz_visibile() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mio_ruolo() = 'coordinatore'
    or public.mio_ruolo() = any (select unnest(aperto_a) from public.quiz_impostazioni where id = 1)
    or (public.e_ospite() and 'infermiere' = any (select unnest(aperto_a)::text from public.quiz_impostazioni where id = 1)), false);
$$;

create or replace function public.casi_visibile() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mio_ruolo() = 'coordinatore'
    or public.mio_ruolo() = any (select unnest(aperto_a) from public.casi_impostazioni where id = 1)
    or public.mio_accesso_completo()
    or (public.e_ospite() and 'infermiere' = any (select unnest(aperto_a)::text from public.casi_impostazioni where id = 1)), false);
$$;

create or replace function public.allen_visibile() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mio_ruolo() = 'coordinatore'
    or public.mio_ruolo() = any (select unnest(aperto_a) from public.allen_impostazioni where id = 1)
    or public.mio_accesso_completo()
    or (public.e_ospite() and 'infermiere' = any (select unnest(aperto_a)::text from public.allen_impostazioni where id = 1)), false);
$$;

-- ---------- Numeri del gruppo: nascosti all'ospite, e senza le risposte degli ospiti ----------
create or replace function public.quiz_esito(p_id int, p_giorno date, p_scelta int) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'scelta', p_scelta, 'esatta', p_scelta = d.corretta, 'corretta', d.corretta,
    'spiegazione', d.spiegazione, 'fonte', d.fonte, 'link', d.link,
    'colleghi', case when not public.e_ospite() then
                (select json_build_object('risposte', count(*), 'esatte', count(*) filter (where esatta))
                 from public.quiz_risposte r where giorno = p_giorno and domanda_id = p_id
                   and not exists (select 1 from public.profili o where o.id = r.utente_id and o.ruolo::text = 'ospite')) end)
  from public.quiz_domande d where d.id = p_id;
$$;

create or replace function public.quiz_revisione() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if public.mio_ruolo() is distinct from 'coordinatore' then raise exception 'Solo il coordinatore'; end if;
  return (select json_build_object(
    'impostazioni', (select json_build_object('data_inizio', data_inizio, 'aperto_a', aperto_a) from public.quiz_impostazioni where id = 1),
    'domande', coalesce(json_agg(json_build_object(
      'id', d.id, 'area', d.area, 'testo', d.domanda, 'opzioni', d.opzioni, 'corretta', d.corretta,
      'spiegazione', d.spiegazione, 'fonte', d.fonte, 'link', d.link, 'approvata', d.approvata,
      'risposte', (select count(*) from public.quiz_risposte r where r.domanda_id = d.id
        and not exists (select 1 from public.profili o where o.id = r.utente_id and o.ruolo::text = 'ospite')),
      'esatte', (select count(*) from public.quiz_risposte r where r.domanda_id = d.id and r.esatta
        and not exists (select 1 from public.profili o where o.id = r.utente_id and o.ruolo::text = 'ospite')))
      order by d.id), '[]'::json))
    from public.quiz_domande d);
end $$;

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
    'gruppo', case when not public.e_ospite() then (select jsonb_agg((select count(*) from public.casi_risposte r
                 where r.caso_id = c.id and r.tappa = p_tappa and r.scelta = opz.i
                   and not exists (select 1 from public.profili o where o.id = r.utente_id and o.ruolo::text = 'ospite')) order by i) from opz) end,
    'risposte_gruppo', case when not public.e_ospite() then (select count(*) from public.casi_risposte r
                 where r.caso_id = c.id and r.tappa = p_tappa
                   and not exists (select 1 from public.profili o where o.id = r.utente_id and o.ruolo::text = 'ospite')) end);
$$;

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
      case when not public.e_ospite() then (select count(distinct r.utente_id) from public.casi_risposte r where r.caso_id = c.id
        and not exists (select 1 from public.profili o where o.id = r.utente_id and o.ruolo::text = 'ospite')) end as partecipanti
    from public.casi c
    where c.stato = 'pubblicato' or public.casi_responsabile()) x), '[]'::json);
end $$;

-- ---------- Corsi e convegni: l'ospite consulta gli eventi, senza sapere chi li ha inseriti ----------
create or replace function public.cv_elenco() returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  v_ruolo ruolo_utente := public.mio_ruolo();
  v_file  text[];
begin
  -- Ospite: solo lettura. Niente icona di chi ha inserito, niente cancellazioni
  -- (gli eventi passati si nascondono: li toglie, con i loro PDF, il primo collega che apre la bacheca).
  if public.e_ospite() then
    return json_build_object('da_rimuovere', '[]'::json, 'coordinatore', false, 'voci', coalesce((
      select json_agg(json_build_object(
        'id', c.id, 'titolo', c.titolo, 'data', c.data, 'data_fine', c.data_fine, 'nota', c.nota,
        'url', c.url, 'percorso', c.percorso, 'nome_file', c.nome_file, 'mio', false, 'eliminabile', false
      ) order by c.data, c.titolo)
      from public.convegni c where coalesce(c.data_fine, c.data) >= public.cv_oggi()), '[]'::json));
  end if;
  if v_ruolo is null then raise exception 'Accesso non valido'; end if;
  with tolti as (
    delete from public.convegni where coalesce(data_fine, data) < public.cv_oggi() returning percorso
  ) select coalesce(array_agg(percorso) filter (where percorso is not null), '{}') into v_file from tolti;
  return json_build_object(
    'da_rimuovere', v_file,
    'coordinatore', v_ruolo = 'coordinatore',
    'voci', coalesce((
      select json_agg(json_build_object(
        'id', c.id, 'titolo', c.titolo, 'data', c.data, 'data_fine', c.data_fine, 'nota', c.nota,
        'url', c.url, 'percorso', c.percorso, 'nome_file', c.nome_file, 'creato', c.creato,
        'avatar', p.avatar,                 -- solo l'icona: chi inserisce resta anonimo
        'mio', c.autore_id = auth.uid(),
        'eliminabile', c.autore_id = auth.uid() or v_ruolo = 'coordinatore'
      ) order by c.data, c.titolo)
      from public.convegni c join public.profili p on p.id = c.autore_id
    ), '[]'::json)
  );
end;
$$;

-- PDF: l'ospite apre solo quelli collegati a un evento
do $$ begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists convegni_file_lettura on storage.objects';
    execute $p$create policy convegni_file_lettura on storage.objects for select to authenticated
      using (bucket_id = 'convegni' and (public.mio_ruolo() is not null
             or (public.e_ospite() and public.cv_file_in_uso(name))))$p$;
  end if;
end $$;

-- ---------- Creazione dalla scheda Personale ----------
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
  if v_ruolo not in ('infermiere', 'referente', 'coordinatore', 'ospite') then return 'SCARTATO ' || p_codice || ': ruolo non valido'; end if;
  -- Codici separati: un ospite non puo' mai coincidere con una riga del foglio dei cambi turno
  if (v_ruolo = 'ospite') <> (upper(trim(p_codice)) like 'OSP%') then
    return 'SCARTATO ' || p_codice || ': i codici degli ospiti, e solo quelli, iniziano con OSP';
  end if;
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

create or replace function public.gp_crea_persona(
  p_codice text, p_cognome text, p_nome text, p_ruolo text, p_password text
) returns public.profili
language plpgsql security definer set search_path = public, extensions, auth as $$
declare
  v_codice text := trim(coalesce(p_codice, ''));
  v_ruolo text := coalesce(nullif(lower(trim(p_ruolo)), ''), 'infermiere');
  v_esito text;
  v public.profili;
begin
  perform public.gp_solo_coordinatore();
  if v_codice !~ '^[A-Za-z0-9]{1,20}$' then raise exception 'Codice non valido: solo lettere e numeri, senza spazi.'; end if;
  if coalesce(trim(p_cognome), '') = '' or coalesce(trim(p_nome), '') = '' then raise exception 'Cognome e nome sono obbligatori.'; end if;
  if v_ruolo not in ('infermiere', 'referente', 'ospite') then raise exception 'Ruolo non valido.'; end if;
  if length(coalesce(p_password, '')) < 4 then raise exception 'La password provvisoria deve avere almeno 4 caratteri.'; end if;
  select * into v from public.profili where lower(codice) = lower(v_codice);
  if found then raise exception 'Il codice % e'' gia'' usato da % %.', v_codice, v.cognome, v.nome; end if;

  v_esito := public.crea_utente(v_codice, trim(p_cognome), trim(p_nome), v_ruolo, p_password);
  if v_esito not like 'CREATO%' then raise exception '%', v_esito; end if;
  update public.profili set primo_accesso = true where codice = v_codice returning * into v;
  return v;
end $$;

-- Verifica: deve comparire 'ospite' nell'elenco dei ruoli
select enumlabel as ruoli from pg_enum where enumtypid = 'public.ruolo_utente'::regtype order by enumsortorder;
