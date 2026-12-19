-- =====================================================================
-- Corsi e convegni: bacheca condivisa
-- Rieseguibile: si incolla tutto nel SQL Editor di Supabase e si preme Run.
-- Non cancella gli eventi gia' inseriti.
--
-- Regole (controllate qui nel database, non nell'app):
--  * chiunque abbia un accesso attivo vede la bacheca e puo' inserire un corso o convegno;
--  * la data dell'evento e' obbligatoria; se dura piu' giorni si puo' indicare la data di fine;
--  * il giorno dopo l'evento la voce si cancella da sola (alla prima apertura della bacheca)
--    e il PDF allegato viene tolto dall'archivio;
--  * serve un link o un PDF (anche entrambi); nota facoltativa, massimo 300 caratteri;
--  * PDF: solo formato PDF, massimo 5 MB (limite dell'archivio, non aggirabile dall'app);
--  * chi inserisce resta anonimo: agli altri si mostra solo la sua icona;
--  * eliminare: chi l'ha inserito oppure il coordinatore;
--  * massimo 10 eventi in programma per persona;
--  * le tabelle non si leggono direttamente: solo tramite le funzioni cv_*.
-- =====================================================================

create table if not exists public.convegni (
  id         bigint generated always as identity primary key,
  autore_id  uuid not null references public.profili(id) on delete cascade,
  titolo     text not null check (char_length(titolo) between 3 and 150),
  data       date not null,
  data_fine  date,
  nota       text check (nota is null or char_length(nota) <= 300),
  url        text check (url is null or (url ~* '^https?://' and char_length(url) <= 500)),
  percorso   text,   -- file PDF nell'archivio "convegni" (cartella = id di chi l'ha caricato)
  nome_file  text,
  creato     timestamptz not null default now(),
  check (url is not null or percorso is not null),
  check (data_fine is null or data_fine >= data)
);
create index if not exists convegni_data on public.convegni (data);
create index if not exists convegni_autore on public.convegni (autore_id);

alter table public.convegni enable row level security;
-- Nessun accesso diretto: solo le funzioni qui sotto (security definer)
revoke all on public.convegni from anon, authenticated;

-- Oggi secondo l'ora italiana (il server lavora in UTC)
create or replace function public.cv_oggi() returns date
language sql stable as $$ select (now() at time zone 'Europe/Rome')::date $$;

-- Usata dalla regola di cancellazione dei file: un PDF ancora collegato a una voce?
create or replace function public.cv_file_in_uso(p_percorso text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.convegni where percorso = p_percorso);
$$;

-- Elenco degli eventi in programma. Prima cancella quelli gia' svolti e restituisce
-- i loro file, che l'app toglie dall'archivio (da_rimuovere).
create or replace function public.cv_elenco() returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  v_ruolo ruolo_utente := public.mio_ruolo();
  v_file  text[];
begin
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

create or replace function public.cv_aggiungi(
  p_titolo text, p_data date, p_data_fine date, p_nota text, p_url text, p_percorso text, p_nome_file text
) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare v_id bigint;
begin
  if public.mio_ruolo() is null then raise exception 'Accesso non valido'; end if;
  p_titolo := nullif(btrim(p_titolo), ''); p_nota := nullif(btrim(p_nota), '');
  p_url := nullif(btrim(p_url), ''); p_percorso := nullif(btrim(p_percorso), '');
  if p_titolo is null or char_length(p_titolo) < 3 then raise exception 'Scrivi un titolo di almeno 3 caratteri'; end if;
  if p_data is null then raise exception 'La data del corso o convegno è obbligatoria'; end if;
  if coalesce(p_data_fine, p_data) < public.cv_oggi() then raise exception 'La data è già passata'; end if;
  if p_data > public.cv_oggi() + 730 then raise exception 'La data è troppo lontana (massimo 2 anni)'; end if;
  if p_data_fine is not null and p_data_fine < p_data then raise exception 'La data di fine è prima di quella di inizio'; end if;
  if p_url is null and p_percorso is null then raise exception 'Allega il PDF oppure inserisci il link'; end if;
  if p_url is not null and p_url !~* '^https?://' then raise exception 'Il link deve iniziare con https://'; end if;
  -- si puo' collegare solo un file caricato da se stessi
  if p_percorso is not null and split_part(p_percorso, '/', 1) <> auth.uid()::text then
    raise exception 'File non valido';
  end if;
  if (select count(*) from public.convegni where autore_id = auth.uid()) >= 10 then
    raise exception 'Hai già 10 eventi in programma: eliminane uno per aggiungerne un altro';
  end if;
  insert into public.convegni (autore_id, titolo, data, data_fine, nota, url, percorso, nome_file)
  values (auth.uid(), left(p_titolo, 150), p_data, p_data_fine, left(p_nota, 300), p_url, p_percorso,
          case when p_percorso is null then null else left(p_nome_file, 150) end)
  returning id into v_id;
  return v_id;
end;
$$;

-- Elimina una voce (chi l'ha inserita o il coordinatore). Restituisce il file da togliere dall'archivio.
create or replace function public.cv_elimina(p_id bigint) returns text
language plpgsql volatile security definer set search_path = public as $$
declare v_percorso text;
begin
  delete from public.convegni
   where id = p_id and (autore_id = auth.uid() or public.mio_ruolo() = 'coordinatore')
  returning percorso into v_percorso;
  if not found then raise exception 'Voce non trovata o non tua'; end if;
  return v_percorso;
end;
$$;

revoke execute on function public.cv_oggi(), public.cv_file_in_uso(text), public.cv_elenco(),
  public.cv_aggiungi(text, date, date, text, text, text, text), public.cv_elimina(bigint) from public, anon;
grant execute on function public.cv_oggi(), public.cv_file_in_uso(text), public.cv_elenco(),
  public.cv_aggiungi(text, date, date, text, text, text, text), public.cv_elimina(bigint) to authenticated;

-- Archivio file privato: solo PDF, massimo 5 MB. Si aprono con link temporanei.
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('convegni', 'convegni', false, 5242880, array['application/pdf'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

    execute 'drop policy if exists convegni_file_lettura on storage.objects';
    execute $p$create policy convegni_file_lettura on storage.objects for select to authenticated
      using (bucket_id = 'convegni' and public.mio_ruolo() is not null)$p$;
    -- ognuno carica solo nella propria cartella
    execute 'drop policy if exists convegni_file_carica on storage.objects';
    execute $p$create policy convegni_file_carica on storage.objects for insert to authenticated
      with check (bucket_id = 'convegni' and public.mio_ruolo() is not null
                  and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    -- cancella: il proprietario, il coordinatore, o chiunque se il file non e' piu' collegato
    -- a nessuna voce (pulizia dei PDF degli eventi scaduti)
    execute 'drop policy if exists convegni_file_elimina on storage.objects';
    execute $p$create policy convegni_file_elimina on storage.objects for delete to authenticated
      using (bucket_id = 'convegni' and public.mio_ruolo() is not null and (
             (storage.foldername(name))[1] = auth.uid()::text
          or public.mio_ruolo() = 'coordinatore'
          or not public.cv_file_in_uso(name)))$p$;
  end if;
end $$;
