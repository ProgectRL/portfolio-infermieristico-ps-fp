-- =====================================================================
-- Consenso al primo accesso (16/12/2026)
-- Rieseguibile: si incolla nel SQL Editor di Supabase e si preme Run.
-- Ognuno vede le condizioni d'uso una sola volta; premendo "Avanti"
-- si salva data e ora dell'accettazione (profili.consenso_il).
-- =====================================================================
alter table public.profili add column if not exists consenso_il timestamptz;

-- Ognuno puo' registrare solo il proprio consenso (la prima data resta)
create or replace function public.accetta_condizioni() returns void
language sql security definer set search_path = public as $$
  update public.profili set consenso_il = coalesce(consenso_il, now()) where id = auth.uid();
$$;
revoke execute on function public.accetta_condizioni() from public, anon;
grant execute on function public.accetta_condizioni() to authenticated;
