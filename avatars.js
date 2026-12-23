// Icone (animali e soggetti dell'emergenza) disegnate in SVG (nessuna immagine esterna).
// Gli identificativi devono coincidere con quelli in supabase (funzione avatar_validi).

const NERO = "#2a2a2e";

function occhio(x, y, iride) {
  if (!iride) {
    return `<ellipse cx="${x}" cy="${y}" rx="4.2" ry="5" fill="${NERO}"/>
      <circle cx="${x + 1.4}" cy="${y - 1.8}" r="1.5" fill="#fff"/>`;
  }
  return `<ellipse cx="${x}" cy="${y}" rx="5" ry="5.8" fill="${iride}"/>
    <ellipse cx="${x}" cy="${y}" rx="2" ry="4.4" fill="${NERO}"/>
    <circle cx="${x + 1.6}" cy="${y - 2}" r="1.4" fill="#fff"/>`;
}
const occhi = (y, iride, d = 12) => occhio(50 - d, y, iride) + occhio(50 + d, y, iride);
const guance = (y, d = 20, c = "#f6a5b5") =>
  `<ellipse cx="${50 - d}" cy="${y}" rx="5" ry="3" fill="${c}" opacity=".55"/><ellipse cx="${50 + d}" cy="${y}" rx="5" ry="3" fill="${c}" opacity=".55"/>`;
const boccaW = (y, c = NERO) =>
  `<path d="M44 ${y} q3 4 6 0 q3 4 6 0" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round"/>`;
const baffi = (y, c = "#555") => `<g stroke="${c}" stroke-width="1.2" stroke-linecap="round" opacity=".7">
  <line x1="30" y1="${y}" x2="16" y2="${y - 3}"/><line x1="30" y1="${y + 4}" x2="16" y2="${y + 5}"/>
  <line x1="70" y1="${y}" x2="84" y2="${y - 3}"/><line x1="70" y1="${y + 4}" x2="84" y2="${y + 5}"/></g>`;

// ---------- Felini ----------
function gatto({ pelo, orecchioInt = "#f4b6c2", iride = "#8bc34a", extra = "", muso = null, contorno = null, orecchieTonde = false, baffiCol = "#555" }) {
  const stroke = contorno ? `stroke="${contorno}" stroke-width="1.5"` : "";
  const orecchie = orecchieTonde
    ? `<circle cx="27" cy="32" r="10" fill="${pelo}" ${stroke}/><circle cx="73" cy="32" r="10" fill="${pelo}" ${stroke}/>
       <circle cx="27" cy="32" r="5" fill="${orecchioInt}"/><circle cx="73" cy="32" r="5" fill="${orecchioInt}"/>`
    : `<path d="M22 44 L26 16 L44 32 Z" fill="${pelo}" ${stroke}/><path d="M78 44 L74 16 L56 32 Z" fill="${pelo}" ${stroke}/>
       <path d="M27 38 L29 23 L38 32 Z" fill="${orecchioInt}"/><path d="M73 38 L71 23 L62 32 Z" fill="${orecchioInt}"/>`;
  return `${orecchie}
    <ellipse cx="50" cy="55" rx="30" ry="26" fill="${pelo}" ${stroke}/>
    ${extra}
    ${muso ? `<ellipse cx="50" cy="66" rx="13" ry="9" fill="${muso}"/>` : ""}
    ${occhi(52, iride)}
    <path d="M46.5 61 h7 l-3.5 4 z" fill="#e88a9a"/>
    ${boccaW(65)}
    ${baffi(64, baffiCol)}`;
}

// ---------- Cani ----------
function cane({ testa, orecchie, muso = "#fff", extra = "", iride = null, orecchiePunta = false, naso = NERO }) {
  const o = orecchiePunta
    ? `<path d="M22 44 L26 14 L44 30 Z" fill="${orecchie}"/><path d="M78 44 L74 14 L56 30 Z" fill="${orecchie}"/>
       <path d="M27 38 L29 22 L38 31 Z" fill="#f4c6cf"/><path d="M73 38 L71 22 L62 31 Z" fill="#f4c6cf"/>`
    : "";
  const oCadenti = orecchiePunta ? "" :
    `<ellipse cx="21" cy="52" rx="10" ry="20" transform="rotate(18 21 52)" fill="${orecchie}"/>
     <ellipse cx="79" cy="52" rx="10" ry="20" transform="rotate(-18 79 52)" fill="${orecchie}"/>`;
  return `${o}
    <ellipse cx="50" cy="52" rx="27" ry="28" fill="${testa}"/>
    ${extra}
    ${oCadenti}
    <ellipse cx="50" cy="66" rx="15" ry="11" fill="${muso}"/>
    ${occhi(50, iride, 11)}
    <ellipse cx="50" cy="61" rx="5.5" ry="4" fill="${naso}"/>
    <path d="M50 65 v3 M44 68 q6 5 12 0" fill="none" stroke="${NERO}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M47 70 q3 7 6 0 z" fill="#ef6f7e"/>`;
}

// ---------- Orsi e simili ----------
function orso({ pelo, muso, orecchioInt, extra = "", naso = NERO }) {
  return `<circle cx="26" cy="30" r="11" fill="${pelo}"/><circle cx="74" cy="30" r="11" fill="${pelo}"/>
    <circle cx="26" cy="30" r="6" fill="${orecchioInt}"/><circle cx="74" cy="30" r="6" fill="${orecchioInt}"/>
    <ellipse cx="50" cy="55" rx="30" ry="27" fill="${pelo}"/>
    ${extra}
    <ellipse cx="50" cy="66" rx="13" ry="10" fill="${muso}"/>
    ${occhi(51, null, 12)}
    <ellipse cx="50" cy="62" rx="5" ry="3.6" fill="${naso}"/>
    <path d="M50 65 v3 M45 68 q5 4 10 0" fill="none" stroke="${NERO}" stroke-width="1.8" stroke-linecap="round"/>`;
}

const DISEGNI = {
  "gatto-rosso": { nome: "Gatto rosso", sfondo: "#fde2c8", svg: () => gatto({
    pelo: "#f4a259", muso: "#fff3e3",
    extra: `<path d="M44 31 q6 3 12 0 M42 36 q8 3 16 0" stroke="#d9823a" stroke-width="3" fill="none" stroke-linecap="round"/>` }) },
  "gatto-nero": { nome: "Gatto nero", sfondo: "#d9d4f5", svg: () => gatto({ pelo: "#2f2f37", orecchioInt: "#6b5b6e", iride: "#c6e05a", baffiCol: "#ccc" }) },
  "gatto-grigio": { nome: "Gatto grigio", sfondo: "#d6eef2", svg: () => gatto({
    pelo: "#9aa5b1", muso: "#e8edf1", iride: "#f2c94c",
    extra: `<path d="M44 31 q6 3 12 0 M42 36 q8 3 16 0 M21 52 h8 M71 52 h8" stroke="#6f7b87" stroke-width="3" fill="none" stroke-linecap="round"/>` }) },
  "gatto-siamese": { nome: "Gatto siamese", sfondo: "#dbe9fb", svg: () => gatto({
    pelo: "#f3e3c8", orecchioInt: "#6b4b3a", iride: "#5aa9e6",
    extra: `<ellipse cx="50" cy="64" rx="17" ry="13" fill="#7a5644" opacity=".85"/>` }) },
  "gatto-bianco": { nome: "Gatto bianco", sfondo: "#fbe3ec", svg: () => gatto({ pelo: "#ffffff", contorno: "#e3d9dc", iride: "#69b3e7" }) },
  "gatto-tricolore": { nome: "Gatto tricolore", sfondo: "#e4f3d9", svg: () => gatto({
    pelo: "#ffffff", contorno: "#e8dfd6", iride: "#e0a73b",
    extra: `<path d="M22 50 q2 -20 22 -22 q-4 14 -22 22z" fill="#f09a45"/><path d="M78 50 q-2 -20 -22 -22 q4 14 22 22z" fill="#3a3a3a"/>` }) },
  "cane-beagle": { nome: "Beagle", sfondo: "#f8e7c7", svg: () => cane({
    testa: "#c98b4e", orecchie: "#6b3e1f", extra: `<path d="M46 26 h8 v30 h-8 z" fill="#fff"/>` }) },
  "cane-dalmata": { nome: "Dalmata", sfondo: "#dceefe", svg: () => cane({
    testa: "#ffffff", orecchie: "#2f2f37",
    extra: `<circle cx="36" cy="34" r="3.5" fill="${NERO}"/><circle cx="64" cy="38" r="3" fill="${NERO}"/><circle cx="58" cy="28" r="2.5" fill="${NERO}"/><circle cx="34" cy="62" r="2.5" fill="${NERO}"/><circle cx="68" cy="62" r="3" fill="${NERO}"/>` }) },
  "cane-golden": { nome: "Golden retriever", sfondo: "#fff1c9", svg: () => cane({ testa: "#e8b04b", orecchie: "#c98a2e", muso: "#f7d58f" }) },
  "cane-carlino": { nome: "Carlino", sfondo: "#efe3f7", svg: () => cane({
    testa: "#e8d3a9", orecchie: "#4a3b30", muso: "#4a3b30",
    extra: `<path d="M40 34 q10 -5 20 0" stroke="#b89b6e" stroke-width="2" fill="none" stroke-linecap="round"/>` }) },
  "cane-husky": { nome: "Husky", sfondo: "#dff3ef", svg: () => cane({
    testa: "#7d8a99", orecchie: "#7d8a99", muso: "#ffffff", iride: "#5ab0f0", orecchiePunta: true,
    extra: `<path d="M24 60 q4 -22 20 -20 q6 6 6 0 q0 6 6 0 q16 -2 20 20 q-26 22 -52 0z" fill="#fff"/>` }) },
  "orso": { nome: "Orso", sfondo: "#f3e0cc", svg: () => orso({ pelo: "#8b5a2b", muso: "#d9b38c", orecchioInt: "#d9b38c" }) },
  "orso-polare": { nome: "Orso polare", sfondo: "#d9ecf7", svg: () => orso({ pelo: "#ffffff", muso: "#f3ead9", orecchioInt: "#f0dccd",
    extra: `<ellipse cx="50" cy="55" rx="30" ry="27" fill="none" stroke="#e1e6ea" stroke-width="1.5"/>` }) },
  "panda": { nome: "Panda", sfondo: "#d8f0d2", svg: () => `
    <circle cx="26" cy="30" r="11" fill="${NERO}"/><circle cx="74" cy="30" r="11" fill="${NERO}"/>
    <ellipse cx="50" cy="55" rx="30" ry="27" fill="#fff" stroke="#e2e2e2" stroke-width="1.5"/>
    <ellipse cx="37" cy="51" rx="8" ry="10" transform="rotate(25 37 51)" fill="${NERO}"/>
    <ellipse cx="63" cy="51" rx="8" ry="10" transform="rotate(-25 63 51)" fill="${NERO}"/>
    <circle cx="38" cy="50" r="3.2" fill="#fff"/><circle cx="62" cy="50" r="3.2" fill="#fff"/>
    <circle cx="38.6" cy="50.4" r="1.8" fill="${NERO}"/><circle cx="62.6" cy="50.4" r="1.8" fill="${NERO}"/>
    <ellipse cx="50" cy="62" rx="5" ry="3.6" fill="${NERO}"/>
    <path d="M50 65 v3 M45 68 q5 4 10 0" fill="none" stroke="${NERO}" stroke-width="1.8" stroke-linecap="round"/>
    ${guance(63, 21)}` },
  "koala": { nome: "Koala", sfondo: "#e3ecd5", svg: () => `
    <circle cx="22" cy="36" r="15" fill="#a0a7b0"/><circle cx="78" cy="36" r="15" fill="#a0a7b0"/>
    <circle cx="22" cy="37" r="9" fill="#ecdfe2"/><circle cx="78" cy="37" r="9" fill="#ecdfe2"/>
    <ellipse cx="50" cy="56" rx="28" ry="26" fill="#b4bbc4"/>
    ${occhi(50, null, 12)}
    <ellipse cx="50" cy="62" rx="7" ry="9" fill="#3b3f47"/>
    <path d="M45 74 q5 3 10 0" fill="none" stroke="${NERO}" stroke-width="1.8" stroke-linecap="round"/>
    ${guance(64, 20)}` },
  "giraffa": { nome: "Giraffa", sfondo: "#d9f0f4", svg: () => `
    <line x1="40" y1="26" x2="38" y2="12" stroke="#c98b3a" stroke-width="4" stroke-linecap="round"/>
    <line x1="60" y1="26" x2="62" y2="12" stroke="#c98b3a" stroke-width="4" stroke-linecap="round"/>
    <circle cx="38" cy="11" r="4.5" fill="#8b5a2b"/><circle cx="62" cy="11" r="4.5" fill="#8b5a2b"/>
    <ellipse cx="22" cy="38" rx="10" ry="5" transform="rotate(-20 22 38)" fill="#f2c14e"/>
    <ellipse cx="78" cy="38" rx="10" ry="5" transform="rotate(20 78 38)" fill="#f2c14e"/>
    <ellipse cx="50" cy="52" rx="24" ry="30" fill="#f2c14e"/>
    <circle cx="36" cy="33" r="4" fill="#c98b3a"/><circle cx="63" cy="30" r="3.5" fill="#c98b3a"/><circle cx="66" cy="45" r="3" fill="#c98b3a"/><circle cx="31" cy="47" r="3" fill="#c98b3a"/>
    <ellipse cx="50" cy="70" rx="18" ry="12" fill="#f3dfae"/>
    ${occhi(46, null, 11)}
    <ellipse cx="44" cy="68" rx="2" ry="3" fill="#8b5a2b"/><ellipse cx="56" cy="68" rx="2" ry="3" fill="#8b5a2b"/>
    <path d="M44 75 q6 4 12 0" fill="none" stroke="${NERO}" stroke-width="1.8" stroke-linecap="round"/>` },
  "leone": { nome: "Leone", sfondo: "#fdf0c4", svg: () => {
    const criniera = Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2;
      return `<circle cx="${(50 + 34 * Math.cos(a)).toFixed(1)}" cy="${(54 + 34 * Math.sin(a)).toFixed(1)}" r="11" fill="#b5651d"/>`;
    }).join("");
    return `${criniera}<circle cx="50" cy="54" r="34" fill="#c8772b"/>
      <circle cx="30" cy="32" r="7" fill="#f2c14e"/><circle cx="70" cy="32" r="7" fill="#f2c14e"/>
      <ellipse cx="50" cy="56" rx="25" ry="24" fill="#f2c14e"/>
      <ellipse cx="50" cy="66" rx="12" ry="9" fill="#fbe7b5"/>
      ${occhi(51, null, 10)}
      <path d="M45.5 60 h9 l-4.5 5 z" fill="#8b4a2b"/>
      ${boccaW(66)}`;
  } },
  "pantera": { nome: "Pantera", sfondo: "#e1dcf3", svg: () => gatto({
    pelo: "#1f1f26", orecchioInt: "#3c3c47", iride: "#f5d547", orecchieTonde: true, baffiCol: "#bbb",
    muso: "#2c2c35" }) },
  "tigre": { nome: "Tigre", sfondo: "#fde6cf", svg: () => gatto({
    pelo: "#f28c28", orecchioInt: "#fff", iride: "#9ccc3c", orecchieTonde: true, muso: "#fff6ea",
    extra: `<path d="M44 30 l6 8 l6 -8 M21 50 h10 M22 58 h8 M79 50 h-10 M78 58 h-8" stroke="${NERO}" stroke-width="3" fill="none" stroke-linecap="round"/>` }) },
  "elefante": { nome: "Elefante", sfondo: "#f6dfe8", svg: () => `
    <ellipse cx="20" cy="50" rx="17" ry="21" fill="#8fa0b3"/><ellipse cx="80" cy="50" rx="17" ry="21" fill="#8fa0b3"/>
    <ellipse cx="21" cy="50" rx="10" ry="14" fill="#f3c6d3"/><ellipse cx="79" cy="50" rx="10" ry="14" fill="#f3c6d3"/>
    <ellipse cx="50" cy="48" rx="25" ry="25" fill="#a5b4c4"/>
    <path d="M44 58 q-2 22 8 26 q8 2 6 -6 q-4 2 -4 -6 l2 -14z" fill="#a5b4c4"/>
    <path d="M47 66 h6 M47 72 h6" stroke="#8fa0b3" stroke-width="1.5"/>
    ${occhi(46, null, 11)}
    ${guance(56, 17)}` },
  "volpe": { nome: "Volpe", sfondo: "#e3f1dc", svg: () => `
    <path d="M20 44 L24 12 L44 30 Z" fill="#e8772e"/><path d="M80 44 L76 12 L56 30 Z" fill="#e8772e"/>
    <path d="M24 12 L27 24 L33 21 Z" fill="${NERO}"/><path d="M76 12 L73 24 L67 21 Z" fill="${NERO}"/>
    <path d="M18 46 q0 -22 32 -22 q32 0 32 22 q-4 18 -32 34 q-28 -16 -32 -34z" fill="#e8772e"/>
    <path d="M20 52 q14 0 30 28 q16 -28 30 -28 q-6 18 -30 30 q-24 -12 -30 -30z" fill="#fff"/>
    ${occhi(48, null, 11)}
    <ellipse cx="50" cy="72" rx="4.5" ry="3.5" fill="${NERO}"/>` },
  "coniglio": { nome: "Coniglio", sfondo: "#fbe3ec", svg: () => `
    <ellipse cx="38" cy="22" rx="8" ry="20" fill="#e2d6cc"/><ellipse cx="62" cy="22" rx="8" ry="20" fill="#e2d6cc"/>
    <ellipse cx="38" cy="22" rx="4" ry="14" fill="#f5b8c6"/><ellipse cx="62" cy="22" rx="4" ry="14" fill="#f5b8c6"/>
    <ellipse cx="50" cy="58" rx="27" ry="24" fill="#e2d6cc"/>
    ${occhi(54, null, 11)}
    <ellipse cx="50" cy="63" rx="3.5" ry="2.6" fill="#ef8aa0"/>
    <path d="M50 65.5 v3 M45 68 q5 4 10 0" fill="none" stroke="${NERO}" stroke-width="1.6" stroke-linecap="round"/>
    <rect x="47.5" y="70" width="5" height="5" rx="1" fill="#fff" stroke="#ddd"/>
    ${guance(64, 18)}` },
  "scimmia": { nome: "Scimmia", sfondo: "#fff0cf", svg: () => `
    <circle cx="20" cy="52" r="10" fill="#8b5e3c"/><circle cx="80" cy="52" r="10" fill="#8b5e3c"/>
    <circle cx="20" cy="52" r="5.5" fill="#f0d0b0"/><circle cx="80" cy="52" r="5.5" fill="#f0d0b0"/>
    <circle cx="50" cy="52" r="30" fill="#8b5e3c"/>
    <path d="M50 40 q-6 -10 -16 -4 q-10 8 -2 22 q-4 14 18 22 q22 -8 18 -22 q8 -14 -2 -22 q-10 -6 -16 4z" fill="#f0d0b0"/>
    ${occhi(50, null, 9)}
    <ellipse cx="47" cy="62" rx="1.5" ry="2" fill="#6b4a2f"/><ellipse cx="53" cy="62" rx="1.5" ry="2" fill="#6b4a2f"/>
    <path d="M42 68 q8 7 16 0" fill="none" stroke="${NERO}" stroke-width="1.8" stroke-linecap="round"/>` },
  "pinguino": { nome: "Pinguino", sfondo: "#d6ebfa", svg: () => `
    <ellipse cx="50" cy="52" rx="30" ry="30" fill="#2b2f3a"/>
    <path d="M50 44 q-10 -14 -20 -2 q-8 14 6 28 q14 10 28 0 q14 -14 6 -28 q-10 -12 -20 2z" fill="#fff"/>
    ${occhi(52, null, 10)}
    <path d="M44 60 h12 l-6 7 z" fill="#f5a524"/>
    ${guance(62, 17)}` },
};

const OCCHI = {"gatto-rosso": [52, 12], "gatto-nero": [52, 12], "gatto-grigio": [52, 12], "gatto-siamese": [52, 12], "gatto-bianco": [52, 12], "gatto-tricolore": [52, 12], "cane-beagle": [50, 11], "cane-dalmata": [50, 11], "cane-golden": [50, 11], "cane-carlino": [50, 11], "cane-husky": [50, 11], "orso": [51, 12], "orso-polare": [51, 12], "panda": [50, 12], "koala": [50, 12], "giraffa": [46, 11], "leone": [51, 10], "pantera": [52, 12], "tigre": [52, 12], "elefante": [46, 11], "volpe": [48, 11], "coniglio": [54, 11], "scimmia": [50, 9], "pinguino": [52, 10]};

// Animali scuri: occhiali rossi per renderli visibili
const SCURI = ["gatto-nero", "pantera"];

// ---------- Accessori: ogni animale esiste in 5 versioni (base + 4 accessori) ----------
const ACCESSORI = {
  occhiali: { nome: "con occhiali", disegna: ([y, d], base) => `<g fill="none" stroke="${SCURI.includes(base) ? "#e53935" : "#1d4e89"}" stroke-width="2.6">
      <circle cx="${50 - d}" cy="${y}" r="8.5" fill="#ffffff" fill-opacity=".25"/><circle cx="${50 + d}" cy="${y}" r="8.5" fill="#ffffff" fill-opacity=".25"/>
      <path d="M${50 - d + 8.5} ${y} q${d - 8.5} -4 ${2 * (d - 8.5)} 0"/></g>` },
  fiocco: { nome: "con fiocco", disegna: () => `<g transform="translate(72 22) rotate(15)">
      <path d="M0 0 L-13 -8 L-13 8 Z M0 0 L13 -8 L13 8 Z" fill="#e8436f" stroke="#b72c53" stroke-width="1.2" stroke-linejoin="round"/>
      <circle r="4" fill="#ff7096" stroke="#b72c53" stroke-width="1.2"/></g>` },
  cuffietta: { nome: "con cuffietta da infermiere", disegna: () => `<g>
      <path d="M31 22 q19 -12 38 0 l-3 10 q-16 -6 -32 0 z" fill="#ffffff" stroke="#b9c3cc" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M47.5 18 h5 v3 h3 v5 h-3 v3 h-5 v-3 h-3 v-5 h3 z" fill="#d93a3a"/></g>` },
  stetoscopio: { nome: "con stetoscopio", disegna: () => `<g fill="none" stroke="#3a6ea5" stroke-width="3" stroke-linecap="round">
      <path d="M30 100 q-4 -16 8 -20 q12 -2 12 10 q0 12 12 10 q12 -2 8 -18"/></g>
      <circle cx="70" cy="80" r="5" fill="#c0c8d0" stroke="#5a6570" stroke-width="2"/>` },
};

const CATALOGO = {};
for (const [base, d] of Object.entries(DISEGNI)) {
  CATALOGO[base] = { nome: d.nome, sfondo: d.sfondo, svg: d.svg };
  for (const [k, acc] of Object.entries(ACCESSORI)) {
    CATALOGO[`${base}--${k}`] = { nome: `${d.nome} ${acc.nome}`, sfondo: d.sfondo,
      svg: () => d.svg() + acc.disegna(OCCHI[base] || [51, 11], base) };
  }
}

// =====================================================================
// Icone a tema emergenza: 24 soggetti x 5 colori = 120 (id "em-soggetto--colore")
// =====================================================================
const COLORI_EM = {
  rosso:  { nome: "rosso",  sfondo: "#fde3e3", c: "#d93a3a", s: "#8f1f1f" },
  blu:    { nome: "blu",    sfondo: "#dceafb", c: "#2f6fc0", s: "#1a3f73" },
  verde:  { nome: "verde",  sfondo: "#dff3e4", c: "#2e9a55", s: "#1b5e33" },
  viola:  { nome: "viola",  sfondo: "#ebe2f8", c: "#7c4dc4", s: "#4a2a80" },
  arancio:{ nome: "arancio",sfondo: "#fdebd6", c: "#e8822e", s: "#9a4c10" },
};
const GR = "#5a6570", CH = "#e9edf1", BI = "#ffffff";
const cuorePath = (cx, cy, k) => `M${cx} ${cy + 22 * k} C${cx - 30 * k} ${cy + 2 * k} ${cx - 26 * k} ${cy - 22 * k} ${cx - 12 * k} ${cy - 22 * k} C${cx - 5 * k} ${cy - 22 * k} ${cx} ${cy - 16 * k} ${cx} ${cy - 12 * k} C${cx} ${cy - 16 * k} ${cx + 5 * k} ${cy - 22 * k} ${cx + 12 * k} ${cy - 22 * k} C${cx + 26 * k} ${cy - 22 * k} ${cx + 30 * k} ${cy + 2 * k} ${cx} ${cy + 22 * k}Z`;
const ecgLinea = (y, x0, x1, col, w = 3.5) =>
  `<path d="M${x0} ${y} H${x0 + (x1 - x0) * .3} l4 -6 l4 6 l3 0 l4 -24 l5 38 l4 -14 l3 0 H${x1}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const fulmine = (x, y, k, col) => `<path d="M${x + 2 * k} ${y - 12 * k} L${x - 6 * k} ${y + 2 * k} H${x} L${x - 2 * k} ${y + 12 * k} L${x + 6 * k} ${y - 2 * k} H${x} Z" fill="${col}"/>`;

const SOGGETTI_EM = {
  "cuore": { nome: "Cuore", svg: (p) => `<path d="${cuorePath(50, 52, 1.25)}" fill="${p.c}" stroke="${p.s}" stroke-width="2.5"/>
    <ellipse cx="36" cy="38" rx="6" ry="4" fill="#fff" opacity=".45" transform="rotate(-30 36 38)"/>` },
  "cuore-battito": { nome: "Cuore che batte", svg: (p) => `<path d="${cuorePath(50, 52, 1.2)}" fill="${p.c}"/>
    ${ecgLinea(52, 10, 90, BI, 4)}` },
  "traccia-ecg": { nome: "Traccia ECG", svg: (p) => `<rect x="10" y="26" width="80" height="48" rx="6" fill="${BI}" stroke="${p.s}" stroke-width="2"/>
    <path d="M10 42 H90 M10 58 H90 M30 26 V74 M50 26 V74 M70 26 V74" stroke="${p.c}" stroke-width="1" opacity=".3"/>
    ${ecgLinea(56, 12, 88, p.c, 3.5)}` },
  "monitor": { nome: "Monitor", svg: (p) => `<rect x="16" y="22" width="68" height="48" rx="6" fill="${p.s}"/>
    <rect x="21" y="27" width="58" height="34" rx="3" fill="#10202c"/>
    ${ecgLinea(46, 23, 62, "#5be37d", 2.5)}
    <text x="76" y="40" font-size="10" font-family="Arial" font-weight="700" fill="#ffd54a" text-anchor="end">98</text>
    <text x="76" y="56" font-size="9" font-family="Arial" font-weight="700" fill="#7fd3ff" text-anchor="end">72</text>
    <circle cx="26" cy="66" r="2" fill="${p.c}"/><circle cx="33" cy="66" r="2" fill="${BI}" opacity=".6"/>
    <rect x="44" y="70" width="12" height="8" fill="${GR}"/><rect x="32" y="78" width="36" height="5" rx="2" fill="${GR}"/>` },
  "defibrillatore": { nome: "Defibrillatore", svg: (p) => `<rect x="18" y="24" width="64" height="54" rx="10" fill="${p.c}" stroke="${p.s}" stroke-width="2.5"/>
    <rect x="38" y="16" width="24" height="10" rx="4" fill="none" stroke="${p.s}" stroke-width="4"/>
    <path d="${cuorePath(50, 50, .85)}" fill="${BI}"/>${fulmine(50, 50, 1, p.c)}` },
  "maschera": { nome: "Maschera ossigeno", svg: (p) => `<path d="M14 40 q-6 12 6 18 M86 40 q6 12 -6 18" stroke="${p.s}" stroke-width="2.5" fill="none"/>
    <path d="M50 18 q-24 10 -28 38 q2 16 28 18 q26 -2 28 -18 q-4 -28 -28 -38z" fill="#d9f0ff" fill-opacity=".85" stroke="${p.c}" stroke-width="3"/>
    <circle cx="50" cy="56" r="7" fill="${p.c}"/><path d="M50 63 q2 14 -6 24" stroke="${p.c}" stroke-width="5" fill="none" stroke-linecap="round"/>` },
  "pallone-ambu": { nome: "Pallone Ambu", svg: (p) => `<ellipse cx="60" cy="40" rx="22" ry="16" transform="rotate(-35 60 40)" fill="${p.c}" stroke="${p.s}" stroke-width="2"/>
    <rect x="34" y="52" width="10" height="12" transform="rotate(-35 39 58)" fill="${GR}"/>
    <path d="M22 64 q-6 8 0 16 q10 8 22 2 q6 -6 2 -14 q-12 -10 -24 -4z" fill="#d9f0ff" stroke="${p.s}" stroke-width="2.5"/>
    <path d="M70 24 q8 -6 14 -2" stroke="${p.s}" stroke-width="3" fill="none"/>` },
  "tubo-endotracheale": { nome: "Tubo endotracheale", svg: (p) => `<path d="M30 22 q-2 40 22 56 q8 5 18 2" fill="none" stroke="${p.s}" stroke-width="13" stroke-linecap="round"/>
    <path d="M30 22 q-2 40 22 56 q8 5 18 2" fill="none" stroke="#e6f4fc" stroke-width="9" stroke-linecap="round"/>
    <path d="M30 26 q-1 30 10 44" fill="none" stroke="${p.c}" stroke-width="2"/>
    <ellipse cx="58" cy="80" rx="12" ry="8" transform="rotate(-15 58 80)" fill="${p.c}" opacity=".6" stroke="${p.s}" stroke-width="1.5"/>
    <rect x="22" y="8" width="16" height="14" rx="3" fill="${p.c}" stroke="${p.s}" stroke-width="2"/>
    <path d="M36 40 q22 -6 34 -18" stroke="${p.s}" stroke-width="2" fill="none"/>
    <ellipse cx="74" cy="18" rx="6" ry="8" fill="${p.c}" stroke="${p.s}" stroke-width="2"/>` },
  "laringoscopio": { nome: "Laringoscopio", svg: (p) => `<rect x="22" y="40" width="16" height="44" rx="6" fill="${p.c}" stroke="${p.s}" stroke-width="2"/>
    <path d="M26 46 h8 M26 52 h8 M26 58 h8 M26 64 h8 M26 70 h8" stroke="${p.s}" stroke-width="1.5"/>
    <path d="M24 40 V30 q0 -6 8 -8 q30 -4 46 6 l-4 6 q-14 -6 -36 -4 v10z" fill="${CH}" stroke="${GR}" stroke-width="2"/>
    <circle cx="72" cy="32" r="3" fill="#ffe680"/>` },
  "siringa": { nome: "Siringa", svg: (p) => `<g transform="rotate(-45 50 50)">
    <rect x="40" y="26" width="20" height="44" rx="3" fill="${BI}" stroke="${GR}" stroke-width="2.5"/>
    <rect x="42" y="46" width="16" height="22" fill="${p.c}" opacity=".8"/>
    <path d="M40 34 h7 M40 42 h7 M40 50 h7 M40 58 h7" stroke="${GR}" stroke-width="1.5"/>
    <rect x="47" y="12" width="6" height="14" fill="${GR}"/><rect x="38" y="8" width="24" height="5" rx="2" fill="${p.s}"/>
    <rect x="46" y="70" width="8" height="5" fill="${GR}"/><path d="M50 75 V94" stroke="${GR}" stroke-width="2"/></g>` },
  "flebo": { nome: "Flebo", svg: (p) => `<path d="M50 8 v6" stroke="${GR}" stroke-width="3"/>
    <path d="M34 16 h32 v34 q0 10 -16 12 q-16 -2 -16 -12z" fill="${BI}" stroke="${GR}" stroke-width="2.5"/>
    <path d="M36 32 h28 v18 q0 8 -14 10 q-14 -2 -14 -10z" fill="${p.c}" opacity=".7"/>
    <path d="M40 22 h20" stroke="${p.s}" stroke-width="2"/>
    <rect x="46" y="62" width="8" height="12" rx="2" fill="${CH}" stroke="${GR}" stroke-width="2"/>
    <path d="M50 74 q0 14 14 18" stroke="${GR}" stroke-width="2.5" fill="none"/><circle cx="50" cy="68" r="2" fill="${p.c}"/>` },
  "sirena": { nome: "Sirena", svg: (p) => `<path d="M30 70 V46 a20 20 0 0 1 40 0 V70z" fill="${p.c}" stroke="${p.s}" stroke-width="2.5"/>
    <path d="M38 46 a12 12 0 0 1 12 -12" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>
    <rect x="22" y="70" width="56" height="12" rx="3" fill="${GR}"/>
    <g stroke="${p.c}" stroke-width="3.5" stroke-linecap="round"><path d="M50 8 v10 M18 24 l8 6 M82 24 l-8 6 M10 48 h9 M90 48 h-9"/></g>` },
  "ambulanza": { nome: "Ambulanza", svg: (p) => `<path d="M8 36 h54 v34 H8z" fill="${BI}" stroke="${GR}" stroke-width="2.5"/>
    <path d="M62 44 h16 l12 14 v12 H62z" fill="${BI}" stroke="${GR}" stroke-width="2.5"/><path d="M66 48 h10 l8 10 H66z" fill="#bfe1f6"/>
    <path d="M8 58 h82" stroke="${p.c}" stroke-width="5"/>
    <path d="M30 40 h6 v6 h6 v6 h-6 v6 h-6 v-6 h-6 v-6 h6z" fill="${p.c}"/>
    <rect x="22" y="28" width="14" height="8" rx="2" fill="${p.c}"/>
    <circle cx="24" cy="72" r="7" fill="${p.s}"/><circle cx="74" cy="72" r="7" fill="${p.s}"/>
    <circle cx="24" cy="72" r="3" fill="${CH}"/><circle cx="74" cy="72" r="3" fill="${CH}"/>` },
  "elisoccorso": { nome: "Elisoccorso", svg: (p) => `<path d="M14 26 h72" stroke="${GR}" stroke-width="4" stroke-linecap="round"/><path d="M50 26 v8" stroke="${GR}" stroke-width="4"/>
    <path d="M24 46 q4 -12 26 -12 q24 0 28 18 q0 12 -20 12 H34 q-12 0 -10 -18z" fill="${p.c}" stroke="${p.s}" stroke-width="2"/>
    <path d="M58 38 q14 2 16 16 H58z" fill="#bfe1f6"/>
    <path d="M24 48 L6 44 v8 l18 4" fill="${p.c}" stroke="${p.s}" stroke-width="2"/>
    <path d="M38 42 h4 v4 h4 v4 h-4 v4 h-4 v-4 h-4 v-4 h4z" fill="${BI}"/>
    <path d="M34 72 h36 M40 64 v8 M62 64 v8" stroke="${GR}" stroke-width="3" stroke-linecap="round"/>` },
  "stella-della-vita": { nome: "Stella della vita", svg: (p) => `<g fill="${p.c}" stroke="${p.s}" stroke-width="1.5">
    ${[0, 60, 120].map((r) => `<rect x="41" y="12" width="18" height="76" rx="2" transform="rotate(${r} 50 50)"/>`).join("")}</g>
    <path d="M50 24 V78" stroke="${BI}" stroke-width="3"/><path d="M50 30 q10 4 0 10 q-10 4 0 10 q10 4 0 10" stroke="${BI}" stroke-width="3" fill="none"/>
    <circle cx="50" cy="26" r="3" fill="${BI}"/>` },
  "stetoscopio": { nome: "Stetoscopio", svg: (p) => `<path d="M30 14 v22 q0 18 18 18 q18 0 18 -18 V14" fill="none" stroke="${p.c}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="30" cy="12" r="4" fill="${GR}"/><circle cx="66" cy="12" r="4" fill="${GR}"/>
    <path d="M48 54 v10 q0 16 16 16" fill="none" stroke="${p.c}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="70" cy="78" r="11" fill="${CH}" stroke="${GR}" stroke-width="3"/><circle cx="70" cy="78" r="5" fill="${p.s}"/>` },
  "termometro": { nome: "Termometro", svg: (p) => `<g transform="rotate(30 50 50)"><rect x="42" y="10" width="16" height="62" rx="8" fill="${BI}" stroke="${GR}" stroke-width="2.5"/>
    <circle cx="50" cy="76" r="12" fill="${p.c}" stroke="${GR}" stroke-width="2.5"/>
    <rect x="46" y="34" width="8" height="40" rx="4" fill="${p.c}"/>
    <path d="M58 22 h-5 M58 30 h-5 M58 38 h-5 M58 46 h-5" stroke="${GR}" stroke-width="1.5"/></g>` },
  "cerotto": { nome: "Cerotto", svg: (p) => `<g transform="rotate(-40 50 50)"><rect x="10" y="36" width="80" height="28" rx="14" fill="#f4c99b" stroke="${p.s}" stroke-width="2"/>
    <rect x="36" y="38" width="28" height="24" rx="3" fill="${p.c}" opacity=".85"/>
    <g fill="${p.s}" opacity=".5"><circle cx="20" cy="45" r="1.5"/><circle cx="26" cy="55" r="1.5"/><circle cx="74" cy="45" r="1.5"/><circle cx="80" cy="55" r="1.5"/></g></g>` },
  "polmoni": { nome: "Polmoni", svg: (p) => `<path d="M50 12 V44 M50 44 q-6 4 -12 4 M50 44 q6 4 12 4" stroke="${p.s}" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M40 30 q-24 4 -26 40 q0 14 12 14 q14 0 16 -14 V36 q0 -6 -2 -6z" fill="${p.c}"/>
    <path d="M60 30 q24 4 26 40 q0 14 -12 14 q-14 0 -16 -14 V36 q0 -6 2 -6z" fill="${p.c}"/>
    <path d="M30 56 q4 6 10 4 M70 56 q-4 6 -10 4" stroke="${BI}" stroke-width="2" fill="none" opacity=".6"/>` },
  "bombola-ossigeno": { nome: "Bombola ossigeno", svg: (p) => `<rect x="34" y="28" width="32" height="62" rx="12" fill="${p.c}" stroke="${p.s}" stroke-width="2"/>
    <rect x="34" y="28" width="32" height="14" rx="7" fill="${BI}" stroke="${p.s}" stroke-width="2"/>
    <rect x="44" y="16" width="12" height="12" fill="${GR}"/><circle cx="50" cy="12" r="6" fill="${CH}" stroke="${GR}" stroke-width="2"/>
    <path d="M56 22 h10 q6 0 6 6" stroke="${GR}" stroke-width="3" fill="none"/>
    <text x="50" y="68" font-size="13" font-family="Arial" font-weight="700" fill="${BI}" text-anchor="middle">O₂</text>` },
  "cronometro": { nome: "Cronometro", svg: (p) => `<rect x="44" y="10" width="12" height="8" rx="2" fill="${p.s}"/><path d="M70 22 l6 -6" stroke="${p.s}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="50" cy="54" r="32" fill="${BI}" stroke="${p.c}" stroke-width="6"/>
    <path d="M50 54 V32 M50 54 l14 8" stroke="${p.s}" stroke-width="4" stroke-linecap="round"/>
    <circle cx="50" cy="54" r="3.5" fill="${p.c}"/>
    <g stroke="${GR}" stroke-width="2"><path d="M50 26 v4 M50 78 v4 M22 54 h4 M74 54 h4"/></g>` },
  "zaino-emergenza": { nome: "Zaino di emergenza", svg: (p) => `<path d="M36 26 q0 -12 14 -12 q14 0 14 12" stroke="${p.s}" stroke-width="5" fill="none"/>
    <rect x="22" y="24" width="56" height="62" rx="12" fill="${p.c}" stroke="${p.s}" stroke-width="2.5"/>
    <rect x="30" y="56" width="40" height="24" rx="6" fill="${p.s}" opacity=".35"/>
    <path d="M45 34 h10 v8 h8 v10 h-8 v8 h-10 v-8 h-8 v-10 h8z" fill="${BI}"/>` },
  "saturimetro": { nome: "Saturimetro", svg: (p) => `<path d="M30 92 V50 q0 -12 12 -12 q12 0 12 12 v42" fill="#f2c7a0" stroke="#c58f62" stroke-width="2"/>
    <rect x="22" y="24" width="56" height="40" rx="12" fill="${p.c}" stroke="${p.s}" stroke-width="2.5"/>
    <rect x="30" y="30" width="40" height="22" rx="3" fill="#10202c"/>
    <text x="50" y="47" font-size="14" font-family="Arial" font-weight="700" fill="#5be37d" text-anchor="middle">98%</text>` },
  "collare-cervicale": { nome: "Collare cervicale", svg: (p) => `<path d="M16 38 q34 -16 68 0 v24 q-34 18 -68 0z" fill="${p.c}" stroke="${p.s}" stroke-width="2.5"/>
    <path d="M42 50 h16 v20 q-8 3 -16 0z" fill="${BI}" stroke="${p.s}" stroke-width="2"/>
    <path d="M22 44 q28 -12 56 0" stroke="${BI}" stroke-width="2" fill="none" opacity=".6"/>
    <rect x="72" y="42" width="10" height="16" rx="2" fill="${p.s}" opacity=".6"/>` },
};

for (const [base, sg] of Object.entries(SOGGETTI_EM)) {
  for (const [k, p] of Object.entries(COLORI_EM)) {
    CATALOGO[`em-${base}--${k}`] = { nome: `${sg.nome} ${p.nome}`, sfondo: p.sfondo, svg: () => sg.svg(p), emergenza: true };
  }
}

export const AVATAR = Object.keys(CATALOGO);
export const eEmergenza = (id) => !!CATALOGO[id]?.emergenza;
export const nomeAvatar = (id) => CATALOGO[id]?.nome || "";

let contatore = 0;
export function svgAvatar(id, dim = 40) {
  const d = CATALOGO[id] || CATALOGO["gatto-rosso"];
  const clip = `c${++contatore}`;
  return `<svg class="avatar" width="${dim}" height="${dim}" viewBox="0 0 100 100" role="img" aria-label="${d.nome}">
    <clipPath id="${clip}"><circle cx="50" cy="50" r="50"/></clipPath>
    <g clip-path="url(#${clip})"><rect width="100" height="100" fill="${d.sfondo}"/>${d.svg()}</g></svg>`;
}

// Copia di un'icona SVG con id interni nuovi. Serve quando la stessa icona compare due volte nella pagina:
// con id uguali il browser usa la prima copia e, se quella e' nascosta, ritaglio e sfumature spariscono.
export function copiaIcona(svg) {
  const n = `k${++contatore}`;
  return svg.replace(/\bid="([^"]+)"/g, `id="${n}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#${n}-$1)`);
}

export const avatarCasuale = () => AVATAR[Math.floor(Math.random() * AVATAR.length)];
