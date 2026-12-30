// Home page con abbellimenti automatici secondo il periodo dell'anno.
// Nessun dato nel database: il tema si calcola dalla data del telefono.
import { stileProAttivo, ic } from "./pro.js";

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Domenica di Pasqua (calendario gregoriano, metodo di Meeus)
export function pasqua(anno) {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mese = Math.floor((h + l - 7 * m + 114) / 31), giorno = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(anno, mese - 1, giorno);
}

// Ogni tema: periodo, colori, decorazioni (emoji animate) e messaggio
export const TEMI = {
  natale: {
    nome: "Natale", icona: "🎄", sfondo: "linear-gradient(135deg, #7f1d1d 0%, #b91c1c 45%, #14532d 100%)",
    particelle: ["❄️", "❄", "✨", "❄️", "⭐"], moto: "cade", ornamenti: "🎄 🎁 🔔 ⭐",
    titolo: "Buone Feste!", messaggio: "Un grazie a chi passa le feste in Pronto Soccorso: anche a Natale, il reparto siamo noi.",
  },
  capodanno: {
    nome: "Capodanno", icona: "🎆", sfondo: "linear-gradient(135deg, #0f172a 0%, #1e1b4b 55%, #4c1d95 100%)",
    particelle: ["✨", "🎆", "🎇", "⭐", "🥂", "🎉"], moto: "brilla", ornamenti: "🎆 🥂 🎉 🕛",
    titolo: "Buon anno!", messaggio: "Nuovo anno, nuovi corsi: è il momento giusto per aggiornare il tuo portfolio.",
  },
  epifania: {
    nome: "Epifania", icona: "🧦", sfondo: "linear-gradient(135deg, #1e3a8a 0%, #4338ca 60%, #a16207 100%)",
    particelle: ["⭐", "✨", "🍬", "🌟", "🍫"], moto: "cade", ornamenti: "🧹 🧦 🍬 ⭐",
    titolo: "Buona Epifania!", messaggio: "L'Epifania tutte le feste porta via… speriamo nella calza ci sia un turno libero!",
  },
  carnevale: {
    nome: "Carnevale", icona: "🎭", sfondo: "linear-gradient(135deg, #be185d 0%, #7c3aed 50%, #0891b2 100%)",
    particelle: ["🎊", "🎉", "🟡", "🔵", "🟣", "🟢"], moto: "cade", ornamenti: "🎭 🎊 🎉 🤡",
    titolo: "Buon Carnevale!", messaggio: "A Carnevale ogni scherzo vale… tranne in triage!",
  },
  pasqua: {
    nome: "Pasqua", icona: "🐣", sfondo: "linear-gradient(135deg, #a7f3d0 0%, #fde68a 50%, #fbcfe8 100%)", testoScuro: true,
    particelle: ["🌸", "🌼", "🥚", "🌷", "🐣"], moto: "cade", ornamenti: "🐣 🥚 🌷 🕊️",
    titolo: "Buona Pasqua!", messaggio: "Auguri di una serena Pasqua a tutto il gruppo, in reparto e a casa.",
  },
  infermiere: {
    nome: "Giornata dell'infermiere", icona: "🩺", sfondo: "linear-gradient(135deg, #1f4e79 0%, #2563eb 60%, #0ea5e9 100%)",
    particelle: ["💙", "🩺", "✨", "💙", "⭐"], moto: "sale", ornamenti: "🩺 💙 🏥 ⭐",
    titolo: "Buona Giornata internazionale dell'infermiere!", messaggio: "12 maggio, nel giorno di Florence Nightingale: grazie per il lavoro di ogni giorno.",
  },
  repubblica: {
    nome: "Festa della Repubblica", icona: "🇮🇹", sfondo: "linear-gradient(90deg, #15803d 0%, #15803d 33%, #f8fafc 33%, #f8fafc 66%, #b91c1c 66%)", testoScuro: true,
    particelle: ["🇮🇹", "✨", "⭐"], moto: "sale", ornamenti: "🇮🇹",
    titolo: "Buona Festa della Repubblica!", messaggio: "2 giugno: auguri a tutti, in turno e a riposo.",
  },
  ferragosto: {
    nome: "Ferragosto", icona: "🍉", sfondo: "linear-gradient(135deg, #0284c7 0%, #06b6d4 55%, #fbbf24 100%)",
    particelle: ["🍉", "☀️", "🌊", "🍦", "🏖️"], moto: "sale", ornamenti: "☀️ 🍉 🏖️ 🍦",
    titolo: "Buon Ferragosto!", messaggio: "Acqua, crema solare e… un pensiero per chi è di turno oggi.",
  },
  estate: {
    nome: "Estate", icona: "☀️", sfondo: "linear-gradient(135deg, #0ea5e9 0%, #38bdf8 50%, #fcd34d 100%)",
    particelle: ["☀️", "🌊", "🐚", "🍦", "🌴"], moto: "sale", ornamenti: "☀️ 🌴 🌊 🕶️",
    titolo: "Buona estate!", messaggio: "Ricordati di bere, anche durante il turno. Buone ferie a chi parte!",
  },
  autunno: {
    nome: "Autunno", icona: "🍂", sfondo: "linear-gradient(135deg, #7c2d12 0%, #c2410c 50%, #ca8a04 100%)",
    particelle: ["🍂", "🍁", "🍂", "🌰"], moto: "cade", ornamenti: "🍂 🍁 🌰 🍄",
    titolo: "Buon autunno!", messaggio: "Tempo di nuovi corsi: dai un'occhiata alle scadenze del tuo portfolio.",
  },
  inverno: {
    nome: "Inverno", icona: "❄️", sfondo: "linear-gradient(135deg, #1e3a8a 0%, #3b82f6 55%, #bfdbfe 100%)",
    particelle: ["❄️", "❄", "✨"], moto: "cade", ornamenti: "❄️ ☕ 🧣",
    titolo: "Buon inverno!", messaggio: "Stagione di influenza e accessi in aumento: forza, gruppo!",
  },
  primavera: {
    nome: "Primavera", icona: "🌷", sfondo: "linear-gradient(135deg, #22c55e 0%, #86efac 50%, #f9a8d4 100%)", testoScuro: true,
    particelle: ["🌸", "🌼", "🦋", "🌷", "🍃"], moto: "cade", ornamenti: "🌷 🌸 🦋 🌼",
    titolo: "Buona primavera!", messaggio: "Le giornate si allungano: buon lavoro a tutto il reparto.",
  },
};

// Sceglie il tema per una data: prima le feste, poi la stagione
export function temaPerData(d = new Date()) {
  const a = d.getFullYear(), m = d.getMonth() + 1, g = d.getDate();
  const md = m * 100 + g; // es. 1225 = 25 dicembre
  const oggi = new Date(a, m - 1, g);
  const giorni = (x) => Math.round((oggi - x) / 86400000);
  const dp = giorni(pasqua(a)); // giorni rispetto alla domenica di Pasqua

  if (md >= 1208 && md <= 1226) return "natale";        // dall'Immacolata a Santo Stefano
  if (md >= 1227 || md <= 102) return "capodanno";      // 27 dicembre - 2 gennaio
  if (md >= 103 && md <= 106) return "epifania";        // 3 - 6 gennaio
  if (dp >= -52 && dp <= -47) return "carnevale";       // giovedì grasso - martedì grasso
  if (dp >= -7 && dp <= 1) return "pasqua";             // Palme - Pasquetta
  if (md === 512) return "infermiere";                  // Giornata internazionale dell'infermiere
  if (md === 602) return "repubblica";
  if (md >= 814 && md <= 816) return "ferragosto";
  if (md >= 621 && md <= 922) return "estate";
  if (md >= 923 && md <= 1207) return "autunno";
  if (md >= 321 && md <= 620) return "primavera";
  return "inverno";
}

function saluto(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? "Buonanotte" : h < 13 ? "Buongiorno" : h < 18 ? "Buon pomeriggio" : "Buonasera";
}

const ridotto = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function particelle(t) {
  if (ridotto()) return "";
  const n = t.moto === "brilla" ? 16 : 18;
  let html = "";
  for (let i = 0; i < n; i++) {
    const e = t.particelle[i % t.particelle.length];
    const sx = Math.round(Math.random() * 96), sy = Math.round(Math.random() * 80);
    const dur = (t.moto === "brilla" ? 1.8 + Math.random() * 1.8 : 6 + Math.random() * 6).toFixed(1);
    const rit = (-Math.random() * Number(dur)).toFixed(1);
    const dim = (0.9 + Math.random() * 0.9).toFixed(2);
    html += `<span class="particella ${t.moto}" style="left:${sx}%;top:${t.moto === "brilla" ? sy + "%" : ""};` +
      `animation-duration:${dur}s;animation-delay:${rit}s;font-size:${dim}rem">${e}</span>`;
  }
  return html;
}

// Riquadro degli auguri a tema (uguale nei due stili, scelta di Lodovico 17/12/2026)
function bannerAuguri(ctx, id, oggi) {
  const t = TEMI[id], io = ctx.io;
  const dataTxt = oggi.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return `<div class="home-banner tema-${id}${t.testoScuro ? " scuro" : ""}" style="background:${t.sfondo}">
      <div class="home-particelle" aria-hidden="true">${particelle(t)}</div>
      <div class="home-testo">
        <div class="home-data">${esc(dataTxt)}</div>
        <div class="home-saluto">${ctx.svgAvatar(io.avatar, 52)}<span>${saluto(oggi)}, ${esc(io.nome)}!</span></div>
        <div class="home-titolo">${esc(t.titolo)}</div>
        <p class="home-messaggio no-ospite">${esc(t.messaggio)}</p>
        <div class="home-ornamenti" aria-hidden="true">${t.ornamenti}</div>
      </div>
    </div>`;
}

let anteprima = ""; // solo per il coordinatore: prova un tema diverso da quello di oggi
let ultimoContesto = null;

// ctx: { io, svgAvatar, miei, stati: {scaduti, inScadenza, lista}, quiz: {visibile, daFare}, casi: {visibile, daFare}, allenamento: bool, cambi: bool, biblioteca: n. documenti nuovi, coordinatore: bool }
export function disegnaHome(ctx) {
  ultimoContesto = ctx;
  if (stileProAttivo()) return disegnaHomePro(ctx);
  const oggi = new Date();
  const id = anteprima || temaPerData(oggi);
  const t = TEMI[id];
  const { io, stati, quiz, cambi, casi } = ctx;

  const avvisi = [];
  if (stati.scaduti) avvisi.push(`<b>${stati.scaduti}</b> ${stati.scaduti === 1 ? "corso scaduto" : "corsi scaduti"}`);
  if (stati.inScadenza) avvisi.push(`<b>${stati.inScadenza}</b> in scadenza`);

  const tessere = [
    quiz?.visibile && { scheda: "quiz", icona: "🧠", nome: "Quiz del giorno",
      testo: quiz.daFare ? "La domanda di oggi ti aspetta" : "Fatto per oggi, torna domani", allerta: quiz.daFare },
    casi?.visibile && { scheda: "casi", icona: "🩺", nome: "Casi clinici", allerta: !!casi.daFare,
      testo: casi.daFare ? `${casi.daFare} ${casi.daFare === 1 ? "caso da risolvere" : "casi da risolvere"}` : "Allenati con un caso a tappe" },
    ctx.allenamento && { scheda: "allenamento", icona: "🎯", nome: "Allenamento", testo: "Ritmi, livelli e sopravvivenza" },
    cambi && { scheda: "cambi", icona: "🔁", nome: "Cambi turno", testo: "Chiedi o controlla un cambio turno" },
    { scheda: "biblioteca", icona: "📖", nome: "Biblioteca", allerta: !!ctx.biblioteca,
      testo: ctx.biblioteca ? `${ctx.biblioteca} ${ctx.biblioteca === 1 ? "documento nuovo" : "documenti nuovi"}` : "Linee guida e documenti utili" },
    ctx.convegni != null && { scheda: "convegni", icona: "🎓", nome: "Corsi e convegni",
      testo: ctx.convegni ? `${ctx.convegni} ${ctx.convegni === 1 ? "evento in programma" : "eventi in programma"}` : ctx.ospite ? "Nessun evento in programma" : "Segnala un evento ai colleghi" },
    !ctx.ospite && { scheda: "miei", icona: "📚", nome: "I miei corsi",
      testo: ctx.miei ? `${ctx.miei} ${ctx.miei === 1 ? "attestato" : "attestati"}${avvisi.length ? " · " + avvisi.join(", ") : ""}` : "Aggiungi il tuo primo corso",
      allerta: !!(stati.scaduti || stati.inScadenza) },
    !ctx.ospite && { scheda: "panoramica", icona: "📊", nome: "Panoramica reparto", testo: "La formazione del gruppo" },
    ctx.segnalazioni && { scheda: "segnalazioni", icona: "💬", nome: "Segnalazioni", testo: "Proposte e segnalazioni sull'app" },
  ].filter(Boolean);

  const scadenze = (stati.lista || []).slice(0, 4).map((s) =>
    `<li><span class="badge stato-${s.stato}">${s.stato === "scaduto" ? "Scaduto" : "In scadenza"}</span> ${esc(s.nome)}${s.data ? ` <small>(${esc(s.data)})</small>` : ""}</li>`).join("");

  $("#home-contenuto").innerHTML = `
    ${bannerAuguri(ctx, id, oggi)}
    <div class="home-tessere">
      ${tessere.map((x) => `<button class="home-tessera${x.allerta ? " allerta" : ""}" data-vai="${x.scheda}">
        <span class="home-icona">${x.icona}</span>
        <span class="home-nome">${esc(x.nome)}</span>
        <span class="home-dettaglio">${x.testo}</span></button>`).join("")}
    </div>
    ${scadenze ? `<div class="card"><h2>Da tenere d'occhio</h2><ul class="home-scadenze">${scadenze}</ul></div>` : ""}
    ${ctx.coordinatore ? `<div class="card home-prova">
      <div class="intestazione"><h2>Anteprima temi</h2><span class="badge stato-nessuna">solo coordinatore</span></div>
      <p class="nota">Il tema cambia da solo con la data. Qui puoi vedere in anteprima come appare negli altri periodi (la scelta non viene salvata e gli altri non la vedono).</p>
      <select id="home-anteprima">
        <option value="">Automatico (oggi: ${esc(TEMI[temaPerData(oggi)].nome)})</option>
        ${Object.entries(TEMI).map(([k, v]) => `<option value="${k}"${k === anteprima ? " selected" : ""}>${v.icona} ${esc(v.nome)}</option>`).join("")}
      </select>
    </div>` : ""}`;

  const sel = $("#home-anteprima");
  if (sel) sel.addEventListener("change", () => { anteprima = sel.value; disegnaHome(ultimoContesto); });
}

// Home nello stile professionale: niente animazioni ne' emoji, prima cio' che scade
function disegnaHomePro(ctx) {
  const oggi = new Date();
  const id = anteprima || temaPerData(oggi);
  const t = TEMI[id];
  const { io, stati, quiz, cambi, casi } = ctx;
  const lista = stati.lista || [];

  const situazione = ctx.ospite ? "" : lista.length
    ? `<div class="card pro-stato allerta">
        <div class="pro-stato-testa">${ic("attenzione", 20)}<h2>Da rinnovare</h2></div>
        <ul class="pro-scadenze">${lista.slice(0, 4).map((s) => `<li>
          <span class="pro-scad-nome">${esc(s.nome)}</span>
          <span class="badge stato-${s.stato}">${s.stato === "scaduto" ? "Scaduto" : "In scadenza"}</span>
          ${s.data ? `<span class="pro-scad-data">${esc(s.data)}</span>` : ""}</li>`).join("")}</ul>
        <button type="button" class="pro-link" data-vai="miei">Apri il portfolio ${ic("freccia", 16)}</button>
      </div>`
    : `<div class="card pro-stato ok"><div class="pro-stato-testa">${ic("esatta", 20)}
        <h2>${ctx.miei ? "Nessuna certificazione in scadenza" : "Portfolio ancora vuoto"}</h2></div>
        <p class="nota">${ctx.miei ? `${ctx.miei} ${ctx.miei === 1 ? "attestato registrato" : "attestati registrati"}. Ti avvisiamo 90 giorni prima di ogni scadenza.`
          : "Registra i tuoi corsi e attestati: bastano pochi secondi ciascuno."}</p></div>`;

  const tessere = [
    quiz?.visibile && { scheda: "quiz", icona: "quiz", nome: "Quiz del giorno",
      testo: quiz.daFare ? "Domanda di oggi da fare" : "Fatto per oggi", allerta: quiz.daFare },
    casi?.visibile && { scheda: "casi", icona: "casi", nome: "Casi clinici", allerta: !!casi.daFare,
      testo: casi.daFare ? `${casi.daFare} ${casi.daFare === 1 ? "caso da risolvere" : "casi da risolvere"}` : "Casi a tappe" },
    ctx.allenamento && { scheda: "allenamento", icona: "allenamento", nome: "Allenamento", testo: "Ritmi, livelli, sopravvivenza" },
    cambi && { scheda: "cambi", icona: "cambi", nome: "Cambi turno", testo: "Richieste e approvazioni" },
    { scheda: "biblioteca", icona: "biblioteca", nome: "Biblioteca", allerta: !!ctx.biblioteca,
      testo: ctx.biblioteca ? `${ctx.biblioteca} ${ctx.biblioteca === 1 ? "documento nuovo" : "documenti nuovi"}` : "Linee guida e documenti" },
    ctx.convegni != null && { scheda: "convegni", icona: "calendario", nome: "Corsi e convegni",
      testo: ctx.convegni ? `${ctx.convegni} ${ctx.convegni === 1 ? "evento in programma" : "eventi in programma"}` : ctx.ospite ? "Nessun evento in programma" : "Segnala un evento" },
    !ctx.ospite && { scheda: "miei", icona: "portfolio", nome: "Portfolio",
      testo: ctx.miei ? `${ctx.miei} ${ctx.miei === 1 ? "attestato" : "attestati"}` : "Registra il primo attestato" },
    !ctx.ospite && { scheda: "panoramica", icona: "panoramica", nome: "Reparto", testo: "Formazione del gruppo" },
    ctx.segnalazioni && { scheda: "segnalazioni", icona: "segnalazioni", nome: "Segnalazioni", testo: "Proposte al coordinatore" },
  ].filter(Boolean);

  $("#home-contenuto").innerHTML = `
    ${bannerAuguri(ctx, id, oggi)}
    ${situazione}
    <div class="pro-tessere">
      ${tessere.map((x) => `<button type="button" class="pro-tessera${x.allerta ? " allerta" : ""}" data-vai="${x.scheda}">
        <span class="pro-tessera-icona">${ic(x.icona, 22)}</span>
        <span class="pro-tessera-testo"><b>${esc(x.nome)}</b><small>${esc(x.testo)}</small></span>
        ${x.allerta ? '<span class="pro-bollino-punto" aria-label="da fare"></span>' : ""}</button>`).join("")}
    </div>
    ${ctx.coordinatore ? `<div class="card home-prova">
      <div class="intestazione"><h2>Anteprima temi</h2><span class="badge stato-nessuna">solo coordinatore</span></div>
      <p class="nota">Il tema cambia da solo con la data. Qui puoi vedere in anteprima come appare negli altri periodi (la scelta non viene salvata e gli altri non la vedono).</p>
      <select id="home-anteprima">
        <option value="">Automatico (oggi: ${esc(TEMI[temaPerData(oggi)].nome)})</option>
        ${Object.entries(TEMI).map(([k, v]) => `<option value="${k}"${k === anteprima ? " selected" : ""}>${v.icona} ${esc(v.nome)}</option>`).join("")}
      </select>
    </div>` : ""}`;

  const sel = $("#home-anteprima");
  if (sel) sel.addEventListener("change", () => { anteprima = sel.value; disegnaHome(ultimoContesto); });
}

// Piccolo segno del periodo accanto al titolo in alto
export function iconaPeriodo() { return TEMI[temaPerData()].icona; }

export function azzeraAnteprima() { anteprima = ""; }
