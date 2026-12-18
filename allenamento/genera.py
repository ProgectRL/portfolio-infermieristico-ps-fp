# Allenamento: genera i dati della sezione partendo dal materiale gia' validato.
#
#   python3 allenamento/genera.py [cartella riconosci-ritmo]
#
# Legge:
#   quiz/domande.json                     100 domande del quiz del giorno (ERC 2025)
#   allenamento/fonti/domande_sfida.json  100 domande validate (ESC 2023 SCA, ERC 2025, politrauma)
#   allenamento/fonti/schede-ritmi.json   24 schede dei ritmi (criteri, trappole, condotta ERC)
#   allenamento/fonti/indice-*.json       112 tracciati verificati (85 generati + 27 PhysioNet)
# Scrive:
#   supabase/10_allenamento.sql   (rieseguibile: domande, ritmi, premi e funzioni allen_*)
#   allenamento/schede.json       schede dei ritmi per l'app (nessuna soluzione dentro)
#   allenamento/premi.json        grafica e soglie dei premi
#   allenamento/tracciati/*.json  campioni dei tracciati, con nomi che non rivelano il ritmo
#                                 (solo se si passa la cartella riconosci-ritmo con i dati)
import json, os, sys, secrets

QUI = os.path.dirname(os.path.abspath(__file__))
RADICE = os.path.dirname(QUI)
F = lambda *p: os.path.join(QUI, *p)
carica = lambda p: json.load(open(p, encoding="utf-8"))

# ---------------------------------------------------------------------
# Ritmi: difficolta', distrattori plausibili e contesto clinico
# ---------------------------------------------------------------------
DIFF_RITMO = {  # 1 = base, 2 = intermedio, 3 = avanzato
    "SR": 1, "BS": 1, "TS": 1, "FA": 1, "FV": 1, "ASIS": 1, "TV": 1,
    "FLA": 2, "TPSV": 2, "BAV1": 2, "BAV3": 2, "BEV": 2, "PEA": 2, "PM": 2, "IDIOV": 2, "GIUNZ": 2, "ART": 2,
    "BAV2M1": 3, "BAV2M2": 3, "BAV21": 3, "TDP": 3, "ASISP": 3, "PMNC": 3, "WPW": 3,
}
# Distrattori: ritmi con cui si confonde davvero, MAI ritmi che sarebbero anch'essi giusti
# (es. per il BAV 2:1 niente Mobitz 1/2, per la torsione niente "TV", per l'asistolia con P niente "asistolia").
SIMILI = {
    "SR": ["BS", "TS", "BAV1", "GIUNZ"], "BS": ["SR", "GIUNZ", "BAV1", "BAV21"],
    "TS": ["SR", "TPSV", "FLA", "FA"], "FA": ["FLA", "BEV", "TS", "TPSV"],
    "FLA": ["FA", "TS", "TPSV", "SR"], "TPSV": ["TS", "FLA", "TV", "FA"],
    "BAV1": ["SR", "BS", "BAV2M1", "GIUNZ"], "BAV2M1": ["BAV2M2", "BAV1", "BAV3", "BEV"],
    "BAV2M2": ["BAV2M1", "BAV3", "BAV1", "BS"], "BAV21": ["BAV3", "BS", "BAV1", "GIUNZ"],
    "BAV3": ["BAV21", "IDIOV", "GIUNZ", "BAV2M2"], "GIUNZ": ["BS", "IDIOV", "SR", "BAV3"],
    "IDIOV": ["GIUNZ", "BAV3", "PM", "TV"], "BEV": ["FA", "BAV2M1", "TV", "WPW"],
    "TV": ["TPSV", "FV", "IDIOV", "FLA"], "TDP": ["FV", "ART", "TPSV", "FA"],
    "FV": ["TDP", "ASIS", "ART", "TV"], "ASIS": ["FV", "ASISP", "PEA"],
    "ASISP": ["BAV3", "PEA", "FV", "PMNC"], "PEA": ["SR", "TS", "BS", "IDIOV", "ASIS"],
    "PM": ["IDIOV", "TV", "PMNC", "BAV3"], "PMNC": ["PM", "BAV3", "ASISP", "BAV2M2"],
    "ART": ["FV", "TDP", "TV"], "WPW": ["TV", "BAV1", "BEV", "TS"],
}
ARRESTO = "Paziente incosciente, non respira normalmente, polso carotideo assente."
CONTESTO = {
    "FV": ARRESTO, "ASIS": ARRESTO, "ASISP": ARRESTO, "PEA": ARRESTO,
    "ART": "Paziente sveglio: risponde alle domande e si muove sulla barella.",
}
SVEGLIO = "Paziente sveglio, polso presente."
INSTABILE = "Paziente sveglio, pallido e sudato; polso presente."
# Scheda PEA: la trappola originale era una nota per chi prepara il gioco, qui serve quella per l'infermiere
TRAPPOLE_APP = {"PEA": ["Un ritmo organizzato al monitor non garantisce il circolo: nell'arresto conta il polso, non lo schermo"]}

# ---------------------------------------------------------------------
# Domande: aree dei Livelli e difficolta'
# ---------------------------------------------------------------------
# Quiz del giorno: senza difficolta' nel sorgente, la si assegna per area.
QUIZ_DIFF = {"BLS adulto": 1, "Primo soccorso": 1, "Sistemi ed etica": 1}
QUIZ_AREA = {"ALS adulto": "ALS", "BLS adulto": "ALS", "Aritmie peri-arresto": "ALS", "Post-ROSC": "ALS"}
SFIDA_AREA = {"E": "SCA", "R": "ALS", "T": "TRAUMA"}

# ---------------------------------------------------------------------
# Premi 1-5 (il 6, titolo personale, escluso da Lodovico). Soglie: premi-allenamento/LEGGIMI.md,
# adattate dove citavano modalita' non realizzate ("Metti in ordine", "Contro il tempo").
# stat: completati | tracciati | esatte | record | ritmi_distinti | liv_ALS | liv_SCA | liv_TRAUMA | liv_RITMI | liv_tutte
# ---------------------------------------------------------------------
PREMI = [
    ("strumento:stetoscopio", "strumenti", "Stetoscopio", "completati", 1, "Primo allenamento completato"),
    ("strumento:monitor", "strumenti", "Monitor multiparametrico", "tracciati", 25, "25 tracciati riconosciuti"),
    ("strumento:defibrillatore", "strumenti", "Defibrillatore", "liv_ALS", 1, "Livello 1 ALS superato"),
    ("strumento:ecg-12", "strumenti", "ECG a 12 derivazioni", "liv_SCA", 1, "Livello 1 SCA superato"),
    ("strumento:collare", "strumenti", "Collare cervicale", "liv_TRAUMA", 1, "Livello 1 Trauma superato"),
    ("strumento:laringoscopio", "strumenti", "Laringoscopio", "liv_RITMI", 1, "Livello 1 Ritmi superato"),
    ("strumento:pallone", "strumenti", "Pallone autoespandibile", "record", 15, "Record di 15 in Sopravvivenza"),
    ("strumento:flebo", "strumenti", "Flebo", "ritmi_distinti", 24, "Tutti i 24 ritmi riconosciuti almeno una volta"),
    ("accenti", "accenti", "Colori d'accento", "completati", 10, "10 allenamenti completati"),
    ("cornice:bronzo", "cornici", "Cornice bronzo", "liv_tutte", 1, "Livello 1 superato in ALS, SCA e Trauma"),
    ("cornice:argento", "cornici", "Cornice argento", "liv_tutte", 2, "Livello 2 superato in ALS, SCA e Trauma"),
    ("cornice:oro", "cornici", "Cornice oro", "liv_tutte", 3, "Livello 3 superato in ALS, SCA e Trauma"),
] + [
    (f"grado:{i + 1}", "gradi", f"Grado {r}", "esatte", s, f"{s} risposte esatte in totale")
    for i, (r, s) in enumerate(zip(["I", "II", "III", "IV", "V", "VI"], [25, 75, 150, 300, 500, 800]))
] + [
    ("tema:notte-ps", "temi", "Tema Notte PS", "tracciati", 100, "100 tracciati riconosciuti"),
    ("tema:elisoccorso", "temi", "Tema Elisoccorso", "liv_RITMI", 3, "Livello 3 Ritmi superato"),
    ("tema:sala-rossa", "temi", "Tema Sala rossa", "record", 30, "Record di 30 in Sopravvivenza"),
]

ATTRIBUZIONE = ("Alcuni tracciati provengono da MIT-BIH Arrhythmia Database, MIT-BIH Malignant Ventricular Ectopy Database "
                "e CU Ventricular Tachyarrhythmia Database (PhysioNet, physionet.org), distribuiti con licenza Open Data Commons "
                "Attribution v1.0 e qui ritagliati e filtrati. Gli altri tracciati sono simulazioni didattiche generate dall'app.")


def sql_str(s):
    return "null" if s is None else "'" + str(s).replace("'", "''") + "'"


def sql_json(o):
    return sql_str(json.dumps(o, ensure_ascii=False, separators=(",", ":"))) + "::jsonb"


def domande():
    out = []
    for q in carica(os.path.join(RADICE, "quiz", "domande.json")):
        out.append({"id": f"Q{q['id']:03d}", "tipo": "domanda", "area": QUIZ_AREA.get(q["area"]),
                    "difficolta": QUIZ_DIFF.get(q["area"], 2),
                    "contenuto": {"area": q["area"], "domanda": q["domanda"], "opzioni": q["opzioni"], "corretta": q["corretta"],
                                  "spiegazione": q["spiegazione"], "fonte": q["fonte"], "link": q.get("link")}})
    for q in carica(F("fonti", "domande_sfida.json")):
        out.append({"id": q["codice"], "tipo": "domanda", "area": SFIDA_AREA[q["codice"][0]], "difficolta": q["difficolta"],
                    "contenuto": {"area": q["area"], "domanda": q["domanda"], "opzioni": q["opzioni"], "corretta": q["corretta"],
                                  "spiegazione": q["spiegazione"], "fonte": q["fonte"], "link": q.get("link")}})
    return out


def misure_testo(t):
    m = t.get("misure") or {}
    p = []
    fc = m.get("fc_ventricolare") if t["origine"] == "generato" else t.get("fc_da_annotazioni")
    if fc:
        p.append(f"FC ventricolare {fc}/min")
    if m.get("fc_atriale") and m.get("fc_atriale") != fc:
        p.append(f"frequenza atriale {m['fc_atriale']}/min")
    if m.get("frequenza_oscillazioni_min"):
        p.append(f"oscillazioni circa {m['frequenza_oscillazioni_min']}/min")
    if m.get("pr_s"):
        a, b = m["pr_s"]
        p.append(f"PR {a:.2f} s".replace(".", ",") if a == b else f"PR {a:.2f}-{b:.2f} s".replace(".", ","))
    if m.get("qrs"):
        p.append(f"QRS {m['qrs']}")
    if m.get("regolarita"):
        p.append(m["regolarita"])
    return ", ".join(p)


def ritmi(cartella):
    nomi_f = F("fonti", "nomi-tracciati.json")
    nomi = carica(nomi_f) if os.path.exists(nomi_f) else {}
    indice = carica(F("fonti", "indice-generati.json")) + carica(F("fonti", "indice-reali.json"))
    out = []
    for n, t in enumerate(indice):
        if t["id"] not in nomi:
            nomi[t["id"]] = secrets.token_hex(6)  # nome casuale: dal file non si capisce il ritmo
        sch = t["scheda"]
        fc = (t.get("misure") or {}).get("fc_ventricolare") if t["origine"] == "generato" else t.get("fc_da_annotazioni")
        if sch in ("TV", "TDP"):
            contesto = ARRESTO if n % 2 else INSTABILE  # la TV puo' essere con o senza polso
        else:
            contesto = CONTESTO.get(sch, SVEGLIO)
        if t["origine"] == "reale":
            origine = (f"Tracciato reale: {t['database']} (PhysioNet), registrazione {t['record']}, "
                       f"derivazione {t['canale']}. Licenza ODC-By 1.0, ritagliato e filtrato.")
        else:
            origine = "Simulazione didattica generata dall'app (derivazione II simulata)."
        out.append({"id": t["id"], "tipo": "ritmo", "area": "RITMI", "difficolta": DIFF_RITMO[sch],
                    "contenuto": {"scheda": sch, "ritmo": t["ritmo"], "file": nomi[t["id"]], "fc": fc or None,
                                  "contesto": contesto, "misure": misure_testo(t), "origine": origine,
                                  "nota": t.get("nota") if t["origine"] == "generato" or "spike" in (t.get("nota") or "") else None}})
        if cartella:
            sotto = "generati" if t["origine"] == "generato" else "reali"
            d = carica(os.path.join(cartella, sotto, t["dati"]))
            os.makedirs(F("tracciati"), exist_ok=True)
            with open(F("tracciati", nomi[t["id"]] + ".json"), "w") as f:
                json.dump({"fs": d["fs"], "unita": "0,01 mV", "c": [round(v * 100) for v in d["campioni"]]}, f, separators=(",", ":"))
    with open(nomi_f, "w") as f:
        json.dump(nomi, f, indent=1, sort_keys=True)
    return out


def schede_app():
    out = []
    for s in carica(F("fonti", "schede-ritmi.json")):
        s = dict(s)
        if s["codice"] in TRAPPOLE_APP:
            s["trappole"] = TRAPPOLE_APP[s["codice"]]
        s["difficolta"] = DIFF_RITMO[s["codice"]]
        out.append(s)
    return out


def premi_app():
    src = carica(os.path.join(RADICE, "allenamento", "fonti", "premi-grafica.json"))
    return {
        "definizioni": [{"id": i, "categoria": c, "nome": n, "stat": st, "soglia": so, "come": come} for i, c, n, st, so, come in PREMI],
        "strumenti": [{"id": s["id"], "nome": s["nome"], "svg": s["svg"]} for s in src["strumenti"]],
        "gradi": [{"id": g["id"], "nome": g["nome"], "svg": g["svg"]} for g in src["gradi"]],
        "cornici": src["cornici"],
        "accenti": src["accenti"],
        "temi": [t for t in src["temi"] if not t["id"].startswith("standard")],
        "attribuzione_tracciati": ATTRIBUZIONE,
    }


def genera_sql(voci, schede):
    schema = open(F("schema_allenamento.sql"), encoding="utf-8").read()
    righe = [schema, "", "-- ---------------------------------------------------------------------",
             "-- Contenuti (generati da allenamento/genera.py: modificare i sorgenti, non questo file)",
             "-- ---------------------------------------------------------------------", "",
             "insert into public.allen_schede (codice, nome, gruppo, difficolta, simili) values"]
    righe.append(",\n".join(
        f"  ({sql_str(s['codice'])}, {sql_str(s['nome'])}, {sql_str(s['gruppo'])}, {s['difficolta']}, "
        f"array[{', '.join(sql_str(x) for x in SIMILI[s['codice']])}]::text[])" for s in schede))
    righe.append("on conflict (codice) do update set nome = excluded.nome, gruppo = excluded.gruppo,\n"
                 "  difficolta = excluded.difficolta, simili = excluded.simili;\n")
    righe.append("insert into public.allen_voci (id, tipo, area, difficolta, contenuto, attiva) values")
    righe.append(",\n".join(
        f"  ({sql_str(v['id'])}, {sql_str(v['tipo'])}, {sql_str(v['area'])}, {v['difficolta']}, {sql_json(v['contenuto'])}, true)"
        for v in voci))
    righe.append("on conflict (id) do update set tipo = excluded.tipo, area = excluded.area, difficolta = excluded.difficolta,\n"
                 "  contenuto = excluded.contenuto, attiva = true;\n")
    righe.append("-- Voci tolte dai sorgenti: restano (per i conteggi gia' fatti) ma non escono piu'")
    righe.append("update public.allen_voci set attiva = false where id not in (" +
                 ", ".join(sql_str(v["id"]) for v in voci) + ");\n")
    righe.append("insert into public.allen_premi_def (id, stat, soglia, ordine) values")
    righe.append(",\n".join(f"  ({sql_str(i)}, {sql_str(st)}, {so}, {k + 1})" for k, (i, c, n, st, so, come) in enumerate(PREMI)))
    righe.append("on conflict (id) do update set stat = excluded.stat, soglia = excluded.soglia, ordine = excluded.ordine;")
    righe.append("delete from public.allen_premi_def where id not in (" + ", ".join(sql_str(p[0]) for p in PREMI) + ");\n")
    righe.append("-- Controllo finale: quante voci per tipo e area")
    righe.append("select tipo, coalesce(area, '(solo Sopravvivenza)') as area, count(*) as voci from public.allen_voci "
                 "where attiva group by 1, 2 order by 1, 2;")
    return "\n".join(righe) + "\n"


if __name__ == "__main__":
    cartella = sys.argv[1] if len(sys.argv) > 1 else None
    schede = schede_app()
    voci = domande() + ritmi(cartella)
    assert set(SIMILI) == set(DIFF_RITMO) == {s["codice"] for s in schede}
    for k, v in SIMILI.items():
        assert len(v) >= 3 and k not in v and all(x in SIMILI for x in v), k
    with open(F("schede.json"), "w", encoding="utf-8") as f:
        json.dump(schede, f, ensure_ascii=False, indent=1)
    with open(F("premi.json"), "w", encoding="utf-8") as f:
        json.dump(premi_app(), f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(RADICE, "supabase", "10_allenamento.sql"), "w", encoding="utf-8") as f:
        f.write(genera_sql(voci, schede))
    from collections import Counter
    print(Counter((v["tipo"], v["area"], v["difficolta"]) for v in voci))
    print(len(voci), "voci")
