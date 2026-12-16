#!/usr/bin/env python3
"""
Importa l'elenco del personale in Supabase creando un account per ogni riga.

Uso (sul proprio PC, mai su GitHub):
    python importa_utenti.py elenco.csv

Il CSV deve avere le colonne (separatore ; oppure ,):
    matricola;cognome;nome;ruolo;password
ruolo = infermiere | referente | coordinatore  (vuoto = infermiere)

Servono due variabili d'ambiente, prese da Supabase > Project Settings > API:
    SUPABASE_URL           es. https://abcd1234.supabase.co
    SUPABASE_SERVICE_KEY   la chiave "secret" (sb_secret_...) o "service_role" (SEGRETA)

Lo script usa solo la libreria standard di Python.
Se una matricola esiste gia', la riga viene saltata.
"""
import csv
import json
import os
import sys
import urllib.error
import urllib.request

DOMINIO_EMAIL = "portfolio.local"   # le email sono fittizie: si accede con la matricola
RUOLI = {"infermiere", "referente", "coordinatore"}


def leggi_csv(percorso):
    with open(percorso, newline="", encoding="utf-8-sig") as f:
        campione = f.read(2048)
        f.seek(0)
        sep = ";" if campione.count(";") >= campione.count(",") else ","
        righe = list(csv.DictReader(f, delimiter=sep))
    risultato, errori = [], []
    for n, r in enumerate(righe, start=2):
        r = {(k or "").strip().lower(): (v or "").strip() for k, v in r.items()}
        ruolo = (r.get("ruolo") or "infermiere").lower()
        if not r.get("matricola") or not r.get("password"):
            errori.append(f"riga {n}: matricola o password mancante")
            continue
        if ruolo not in RUOLI:
            errori.append(f"riga {n}: ruolo '{ruolo}' non valido")
            continue
        if len(r["password"]) < 6:
            errori.append(f"riga {n}: la password deve avere almeno 6 caratteri")
            continue
        risultato.append({**r, "ruolo": ruolo})
    return risultato, errori


def intestazioni(chiave):
    h = {"apikey": chiave, "Content-Type": "application/json"}
    # Le chiavi vecchie (JWT "service_role") vanno anche come Bearer;
    # le nuove "sb_secret_..." bastano nell'intestazione apikey.
    if not chiave.startswith("sb_"):
        h["Authorization"] = f"Bearer {chiave}"
    return h


def crea_utente(url, chiave, p):
    corpo = {
        "email": f"{p['matricola'].lower()}@{DOMINIO_EMAIL}",
        "password": p["password"],
        "email_confirm": True,
        "app_metadata": {
            "matricola": p["matricola"],
            "cognome": p.get("cognome", ""),
            "nome": p.get("nome", ""),
            "ruolo": p["ruolo"],
        },
    }
    req = urllib.request.Request(
        f"{url.rstrip('/')}/auth/v1/admin/users",
        data=json.dumps(corpo).encode(),
        method="POST",
        headers=intestazioni(chiave),
    )
    try:
        with urllib.request.urlopen(req) as r:
            return True, r.status
    except urllib.error.HTTPError as e:
        testo = e.read().decode(errors="replace")
        if e.code == 422 and ("already" in testo or "exists" in testo):
            return None, "gia' presente"
        return False, f"{e.code} {testo}"


def main():
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(1)
    url = os.environ.get("SUPABASE_URL")
    chiave = os.environ.get("SUPABASE_SERVICE_KEY")
    if not url or not chiave:
        print("Imposta prima SUPABASE_URL e SUPABASE_SERVICE_KEY (vedi guida).")
        sys.exit(1)

    persone, errori = leggi_csv(sys.argv[1])
    for e in errori:
        print("SCARTATA ", e)
    creati = saltati = falliti = 0
    for p in persone:
        ok, info = crea_utente(url, chiave, p)
        nome = f"{p['matricola']} {p.get('cognome', '')} {p.get('nome', '')}".strip()
        if ok:
            creati += 1
            print("CREATO   ", nome, f"({p['ruolo']})")
        elif ok is None:
            saltati += 1
            print("GIA' C'E'", nome)
        else:
            falliti += 1
            print("ERRORE   ", nome, info)
    print(f"\nCreati {creati}, gia' presenti {saltati}, errori {falliti}, scartate {len(errori)}.")


if __name__ == "__main__":
    main()
