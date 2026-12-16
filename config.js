// Configurazione dell'app.
// Finche' i due valori restano vuoti l'app gira in MODALITA' DEMO:
// dati di prova salvati solo nel browser, utile per provarla.
//
// Dopo aver creato il progetto Supabase incolla qui:
//   Project Settings > API > Project URL        -> SUPABASE_URL
//   Project Settings > API > anon public key    -> SUPABASE_ANON_KEY
// La chiave "anon" e' pubblica per natura: i dati restano protetti dai
// permessi del database. NON mettere mai qui la chiave "service_role".
window.APP_CONFIG = {
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",
  NOME_STRUTTURA: "Pronto Soccorso",
  DOMINIO_EMAIL: "portfolio.local",
  GIORNI_PREAVVISO_SCADENZA: 90,
};
