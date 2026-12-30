// Configurazione dell'app.
// Finche' i due valori restano vuoti l'app gira in MODALITA' DEMO:
// dati di prova salvati solo nel browser, utile per provarla.
//
// Dopo aver creato il progetto Supabase incolla qui:
//   Project Settings > API > Project URL        -> SUPABASE_URL
//   Project Settings > API Keys > publishable (anon) key -> SUPABASE_ANON_KEY
// La chiave "anon" e' pubblica per natura: i dati restano protetti dai
// permessi del database. NON mettere mai qui la chiave "service_role".
window.APP_CONFIG = {
  SUPABASE_URL: "https://qpljwmlgffubciowynmf.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_XttJbCgZKctEfTtyrearBw__0TF9UWE",
  NOME_STRUTTURA: "Pronto Soccorso",
  DOMINIO_EMAIL: "portfolio.local",
  GIORNI_PREAVVISO_SCADENZA: 90,
  // Cambi turno: indirizzo della web app Apps Script (quello che finisce con /exec)
  CAMBI_TURNO_URL: "https://script.google.com/macros/s/AKfycbz9U9z6oaFYAydCVxdsELQkWs54udavW453LzBvZyupfUoQB25lr3eccbdoRJFQM0TsZg/exec",
  // Chi vede la scheda "Cambi turno". Periodo di prova: solo il coordinatore.
  // Per aprirla a tutti: ["infermiere", "referente", "coordinatore"]
  // Gli ospiti non la vedono mai, neppure se aggiunti qui.
  CAMBI_TURNO_VISIBILE_A: ["infermiere", "referente", "coordinatore"],
  // Chi vede la Home a tema stagionale (aperta a tutti dal 16/12/2026).
  // Per aprirla a tutti: ["infermiere", "referente", "coordinatore"]
  HOME_VISIBILE_A: ["infermiere", "referente", "coordinatore", "ospite"],
  // Nuovo stile professionale (icone a linea, barra in basso, tema scuro). Aperto a tutti dal 17/12/2026.
  // Per tornare alla prova solo per il coordinatore: ["coordinatore"]
  STILE_PRO_VISIBILE_A: ["infermiere", "referente", "coordinatore", "ospite"],
};
