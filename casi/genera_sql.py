"""Genera supabase/08_casi_clinici.sql da casi/schema_casi.sql + casi/casi.json.

Uso:  python3 casi/genera_sql.py
I casi nuovi entrano in BOZZA: li pubblica il coordinatore dall'app.
Il primo caso di esempio entra gia' pubblicato (la sezione e' visibile solo a coordinatore e referenti).
"""
import json
from pathlib import Path

QUI = Path(__file__).resolve().parent
casi = json.loads((QUI / "casi.json").read_text(encoding="utf-8"))
PUBBLICATI_SUBITO = {"stemi-fv-notte", "politrauma-moto", "folgorazione-manutentore", "fulmine-vigneto", "alta-tensione-cabina"}


def lit(s):
    return "'" + s.replace("'", "''") + "'"


righe = []
for c in casi:
    for t in c["tappe"]:
        giuste = [o for o in t["opzioni"] if o.get("corretta")]
        assert len(giuste) == 1, f"{c['codice']} / {t['titolo']}: serve una sola risposta giusta"
    stato = "pubblicato" if c["codice"] in PUBBLICATI_SUBITO else "bozza"
    pub = "now()" if stato == "pubblicato" else "null"
    righe.append(
        f"insert into public.casi (codice, titolo, stato, pubblicato_il, contenuto) values\n"
        f"  ({lit(c['codice'])}, {lit(c['titolo'])}, '{stato}', {pub}, {lit(json.dumps(c, ensure_ascii=False))}::jsonb)\n"
        f"on conflict (codice) do update set titolo = excluded.titolo, contenuto = excluded.contenuto;"
    )

sql = (QUI / "schema_casi.sql").read_text(encoding="utf-8") + "\n-- Casi (da casi/casi.json)\n" + "\n\n".join(righe) + "\n"
(QUI.parent / "supabase" / "08_casi_clinici.sql").write_text(sql, encoding="utf-8")
print(f"Scritti {len(casi)} casi in supabase/08_casi_clinici.sql")
