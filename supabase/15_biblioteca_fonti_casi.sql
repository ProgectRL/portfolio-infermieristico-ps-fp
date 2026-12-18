-- Biblioteca: fonti dei casi clinici su folgorazione, fulmine e post-rianimazione (18/12/2026).
-- Solo link ufficiali (niente PDF caricati). Si puo' rieseguire: aggiorna le voci con lo stesso indirizzo e aggiunge le nuove.
-- La linea guida ERC-ESICM 2025 sul post-rianimazione e' gia' in Biblioteca come "Chapter 7" delle ERC 2025
-- (stesso documento, pubblicato anche su Intensive Care Medicine): si aggiorna il titolo invece di creare un doppione.

update public.biblioteca b set titolo = v.titolo, categoria = v.categoria, descrizione = v.descrizione
from (values
 ('AHA 2025 - Part 10: Adult and Pediatric Special Circumstances of Resuscitation', 'Circostanze speciali: folgorazione e fulmine', 'Linee guida American Heart Association 2025 (Cao D et al., Circulation 2025;152 Suppl 2:S578-S672), accesso libero. Da qui la parte sulla folgorazione dei casi clinici; tratta anche anafilassi, annegamento, ipotermia, intossicazioni, gravidanza.', 'link', 'https://doi.org/10.1161/CIR.0000000000001380'),
 ('Wilderness Medical Society - Lesioni da fulmine: prevenzione e trattamento (aggiornamento 2014)', 'Circostanze speciali: folgorazione e fulmine', 'Davis C et al., Wilderness Environ Med 2014;25(4 Suppl):S86-S95. Ultima versione della linea guida WMS sulle lesioni da fulmine: triage inverso, arresto respiratorio, lesioni per organo.', 'link', 'https://doi.org/10.1016/j.wem.2014.08.011'),
 ('Chapter 7 - Adult post resuscitation care (linee guida ERC-ESICM 2025)', 'Linee guida ERC 2025 - versione originale (inglese)', 'Linee guida congiunte ERC ed ESICM (European Society of Intensive Care Medicine), Nolan JP et al. Testo completo su Resuscitation (rivista ufficiale ERC), accesso libero; pubblicato anche su Intensive Care Med 2025;51:2213-2288.', 'link', 'https://www.resuscitationjournal.com/article/S0300-9572(25)00321-1/fulltext')
) as v(titolo, categoria, descrizione, tipo, url)
where b.url = v.url;

insert into public.biblioteca (titolo, categoria, descrizione, tipo, url)
select v.* from (values
 ('AHA 2025 - Part 10: Adult and Pediatric Special Circumstances of Resuscitation', 'Circostanze speciali: folgorazione e fulmine', 'Linee guida American Heart Association 2025 (Cao D et al., Circulation 2025;152 Suppl 2:S578-S672), accesso libero. Da qui la parte sulla folgorazione dei casi clinici; tratta anche anafilassi, annegamento, ipotermia, intossicazioni, gravidanza.', 'link', 'https://doi.org/10.1161/CIR.0000000000001380'),
 ('Wilderness Medical Society - Lesioni da fulmine: prevenzione e trattamento (aggiornamento 2014)', 'Circostanze speciali: folgorazione e fulmine', 'Davis C et al., Wilderness Environ Med 2014;25(4 Suppl):S86-S95. Ultima versione della linea guida WMS sulle lesioni da fulmine: triage inverso, arresto respiratorio, lesioni per organo.', 'link', 'https://doi.org/10.1016/j.wem.2014.08.011')
) as v(titolo, categoria, descrizione, tipo, url)
where not exists (select 1 from public.biblioteca b where b.url = v.url);

select categoria, count(*) from public.biblioteca group by categoria order by categoria;
