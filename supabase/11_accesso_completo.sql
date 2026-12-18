-- =====================================================================
-- Versione completa per singole persone (18/12/2026)
-- Rieseguibile: si incolla tutto nel SQL Editor di Supabase e si preme Run.
--
-- "Versione completa" = le sezioni oggi riservate a coordinatore e referenti:
--   * Casi clinici a tappe
--   * Allenamento (Riconosci il ritmo, Sopravvivenza, Livelli per area, premi)
-- Chi ha profili.accesso_completo = true vede queste due sezioni come un referente,
-- ma SENZA i privilegi da referente: resta infermiere, vede solo i propri dati
-- (niente quadro per persona, niente dati altrui, niente bozze dei casi).
--
-- In fondo: abilitazione di Gattuso Anna.
-- =====================================================================

alter table public.profili add column if not exists accesso_completo boolean not null default false;

-- L'utente collegato ha la versione completa?
create or replace function public.mio_accesso_completo() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select accesso_completo from public.profili where id = auth.uid() and attivo), false);
$$;

-- Casi clinici: visibile anche a chi ha la versione completa
create or replace function public.casi_visibile() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mio_ruolo() = 'coordinatore'
    or public.mio_ruolo() = any (select unnest(aperto_a) from public.casi_impostazioni where id = 1)
    or public.mio_accesso_completo(), false);
$$;

-- Allenamento: visibile anche a chi ha la versione completa
create or replace function public.allen_visibile() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mio_ruolo() = 'coordinatore'
    or public.mio_ruolo() = any (select unnest(aperto_a) from public.allen_impostazioni where id = 1)
    or public.mio_accesso_completo(), false);
$$;

-- Per abilitare/togliere in futuro (solo il coordinatore), per codice:
--   select public.imposta_accesso_completo('1234', true);   -- abilita
--   select public.imposta_accesso_completo('1234', false);  -- toglie
create or replace function public.imposta_accesso_completo(p_codice text, p_si boolean) returns text
language plpgsql volatile security definer set search_path = public as $$
declare v_nome text;
begin
  if auth.uid() is not null and public.mio_ruolo() is distinct from 'coordinatore' then
    raise exception 'Solo il coordinatore';
  end if;
  update public.profili set accesso_completo = p_si where codice = p_codice
    returning cognome || ' ' || nome into v_nome;
  if v_nome is null then raise exception 'Codice % non trovato', p_codice; end if;
  return v_nome || ': versione completa ' || case when p_si then 'ATTIVA' else 'tolta' end;
end $$;

revoke execute on function public.mio_accesso_completo(), public.imposta_accesso_completo(text, boolean)
  from public, anon, authenticated;
revoke execute on function public.casi_visibile(), public.allen_visibile() from public, anon, authenticated;

-- (gli utenti non possono modificare profili: update gia' revocato in 01_schema.sql)

-- ---------------------------------------------------------------------
-- Abilitazione: Gattuso Anna (resta infermiere)
-- ---------------------------------------------------------------------
update public.profili set accesso_completo = true
where lower(cognome) = 'gattuso' and lower(nome) = 'anna';

-- Verifica: deve comparire una sola riga, ruolo infermiere
select codice, cognome, nome, ruolo, accesso_completo
from public.profili where accesso_completo;
