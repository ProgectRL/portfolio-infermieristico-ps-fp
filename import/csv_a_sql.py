#!/usr/bin/env python3
"""
Trasforma l'elenco del personale (CSV) in comandi SQL da incollare in
Supabase > SQL Editor. Non serve nessuna chiave segreta.

Uso:
    python csv_a_sql.py elenco.csv > importa.sql

Colonne del CSV (separatore ; oppure ,): codice;cognome;nome;ruolo;password
"""
import csv
import sys


def q(v):
    return "'" + (v or "").strip().replace("'", "''") + "'"


def main():
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(1)
    with open(sys.argv[1], newline="", encoding="utf-8-sig") as f:
        campione = f.read(2048)
        f.seek(0)
        sep = ";" if campione.count(";") >= campione.count(",") else ","
        righe = list(csv.DictReader(f, delimiter=sep))
    valori = []
    for r in righe:
        r = {(k or "").strip().lower(): v for k, v in r.items()}
        if not (r.get("codice") or "").strip():
            continue
        valori.append(f"select public.crea_utente({q(r.get('codice'))}, {q(r.get('cognome'))}, "
                      f"{q(r.get('nome'))}, {q(r.get('ruolo'))}, {q(r.get('password'))}) as esito")
    print("-- Importazione personale: incolla in Supabase > SQL Editor e premi Run")
    print("\nunion all\n".join(valori) + ";")


if __name__ == "__main__":
    main()
