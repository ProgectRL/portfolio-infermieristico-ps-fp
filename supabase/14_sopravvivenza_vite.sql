-- =====================================================================
-- 14 - Allenamento, Sopravvivenza: nuove regole delle vite (18/12/2026)
--  * si parte con 1 vita (prima erano 3);
--  * ogni 25 risposte esatte di fila si guadagna una vita (prima 10);
--  * massimo 3 vite; ogni errore toglie una vita e azzera la serie.
-- Aggiorna solo le funzioni allen_inizia e allen_rispondi (rieseguibile).
-- Le partite gia' in corso restano con le vite che hanno.
-- Lo stesso cambiamento e' gia' anche in 10_allenamento.sql.
-- =====================================================================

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
