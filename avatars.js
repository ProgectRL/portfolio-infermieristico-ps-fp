// Avatar animali disegnati in SVG (nessuna immagine esterna).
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

export const AVATAR = Object.keys(CATALOGO);
export const nomeAvatar = (id) => CATALOGO[id]?.nome || "";

let contatore = 0;
export function svgAvatar(id, dim = 40) {
  const d = CATALOGO[id] || CATALOGO["gatto-rosso"];
  const clip = `c${++contatore}`;
  return `<svg class="avatar" width="${dim}" height="${dim}" viewBox="0 0 100 100" role="img" aria-label="${d.nome}">
    <clipPath id="${clip}"><circle cx="50" cy="50" r="50"/></clipPath>
    <g clip-path="url(#${clip})"><rect width="100" height="100" fill="${d.sfondo}"/>${d.svg()}</g></svg>`;
}

export const avatarCasuale = () => AVATAR[Math.floor(Math.random() * AVATAR.length)];
