-- =====================================================================
-- Password provvisorie (16/12/2026)
-- Ogni password impostata dal coordinatore (iniziale o reimpostata dalla
-- scheda Personale) e' provvisoria: al primo accesso l'app chiede di
-- sceglierne una propria (almeno 8 caratteri, diversa dal codice e da
-- quella provvisoria). Chi l'ha gia' scelta resta com'e'.
-- =====================================================================
alter table public.profili add column if not exists password_propria_il timestamptz;

-- Chiamata dall'app dopo il cambio password: controlla che non sia il codice
-- e registra quando la persona ha scelto la sua password.
create or replace function public.password_cambiata() returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
declare v_codice text;
begin
  select p.codice into v_codice from public.profili p join auth.users u on u.id = p.id
  where p.id = auth.uid() and u.encrypted_password = crypt(p.codice, u.encrypted_password);
  if found then raise exception 'La password non può essere uguale al tuo codice.'; end if;
  update public.profili
     set deve_cambiare_password = false, primo_accesso = false, password_propria_il = now()
   where id = auth.uid();
end $$;
revoke execute on function public.password_cambiata() from public, anon;
grant execute on function public.password_cambiata() to authenticated;

-- ---------- UNA TANTUM (16/12/2026) ----------
-- Chi non e' mai entrato ha ancora la password iniziale; chi ha la password
-- uguale al codice la deve cambiare comunque. Coordinatore escluso.
update public.profili p
   set primo_accesso = true
  from auth.users u
 where u.id = p.id and p.attivo and p.ruolo <> 'coordinatore'
   and p.password_propria_il is null
   and (u.last_sign_in_at is null or u.encrypted_password = extensions.crypt(p.codice, u.encrypted_password));

-- Verifica: quante persone dovranno scegliere la password
select count(*) filter (where primo_accesso) as da_cambiare, count(*) as totale from public.profili where attivo;
