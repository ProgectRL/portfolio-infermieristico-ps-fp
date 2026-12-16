-- =====================================================================
-- Comandi utili per l'amministratore (Supabase > SQL Editor)
-- Sostituisci i valori tra apici prima di eseguire.
-- =====================================================================

-- Cambiare il ruolo di una persona
-- Aggiungere una persona (ora si fa dall'app: scheda Personale del coordinatore)
-- select public.crea_utente('12345', 'Rossi', 'Giulia', 'infermiere', 'PasswordIniziale1');

-- update public.profili set ruolo = 'referente' where codice = '12345';

-- Disattivare una persona: ora si fa dall'app (scheda Personale), che blocca anche l'accesso
-- update public.profili set attivo = false where codice = '12345';

-- Aggiungere un corso al catalogo (validita_anni null = non scade)
-- insert into public.corsi (nome, validita_anni, ordine) values ('PBLS', 2, 25);

-- Riepilogo: quanti attestati per corso
select c.nome, count(a.id) as attestati
from public.corsi c left join public.attestati a on a.corso_id = c.id
group by c.nome, c.ordine order by c.ordine;
