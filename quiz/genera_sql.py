# Genera supabase/04_quiz.sql (tabelle, funzioni e le domande) da quiz/domande.json.
# Uso:  python3 quiz/domande.py quiz/domande.json   (se cambi le domande)
#       python3 quiz/genera_sql.py
import json, pathlib
radice = pathlib.Path(__file__).resolve().parent.parent
domande = json.loads((radice / "quiz" / "domande.json").read_text(encoding="utf-8"))
schema = (radice / "quiz" / "schema_quiz.sql").read_text(encoding="utf-8")
q = lambda s: "'" + str(s).replace("'", "''") + "'"
righe = [f"({d['id']}, {q(d['area'])}, {q(d['domanda'])}, {q(json.dumps(d['opzioni'], ensure_ascii=False))}::jsonb, "
         f"{d['corretta']}, {q(d['spiegazione'])}, {q(d['fonte'])}, {q(d['link'])})" for d in domande]
dati = ("\n-- ---------- Le domande (rieseguibile: aggiorna i testi, NON tocca 'approvata') ----------\n"
        "insert into public.quiz_domande (id, area, domanda, opzioni, corretta, spiegazione, fonte, link) values\n"
        + ",\n".join(righe) +
        "\non conflict (id) do update set area = excluded.area, domanda = excluded.domanda, opzioni = excluded.opzioni,\n"
        "  corretta = excluded.corretta, spiegazione = excluded.spiegazione, fonte = excluded.fonte, link = excluded.link;\n")
(radice / "supabase" / "04_quiz.sql").write_text(schema + dati, encoding="utf-8")
print("ok", len(domande), "domande")
