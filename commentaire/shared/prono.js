// =============================================================
//  prono.js — onglet « Prono » du contrôle + barre rapide
//  Échauffement : un appui lance la prédiction (titre et durée par défaut).
//  Fin du match : un double appui valide l'équipe gagnante.
// =============================================================
import { $, esc, toast } from "./outils.js";
import { P, configure, compte, connecter, deconnecter, verifier, adresseRetour, derniere, lancer, fermer, annuler, valider } from "./twitch.js";

let ctx = () => null;                // () => { m, e, points } fourni par le contrôle
let pred = null;                     // dernière prédiction de la chaîne
let cleRendu = "", occupe = false, boucle = null, barreMasquee = "";

const EN_COURS = (p) => p && (p.status === "ACTIVE" || p.status === "LOCKED");
const titreDefaut = (m) => (P.titre || `Qui gagne : ${m.A.court} ou ${m.B.court} ?`).slice(0, 45);
const nomIssue = (eq) => (eq.nom || eq.court || "").slice(0, 25);

// Quelle issue correspond à l'équipe A ou B : seulement si le nom correspond exactement
// (une prédiction d'un autre match ne doit jamais être validée par erreur)
function issueDe(p, c, m) {
  const t = nomIssue(m[c]).trim().toLowerCase();
  return (p.outcomes || []).find((x) => (x.title || "").trim().toLowerCase() === t) || null;
}

export async function initProno(fournir) {
  ctx = fournir;
  $("#pProno").addEventListener("click", clic);
  $("#barreProno").addEventListener("click", clic);
  if (compte()) { await verifier(); await rafraichir(); }
  rendre(true);
  setInterval(tic, 1000);
}

// Relit la prédiction sur Twitch : souvent si elle est en cours, rarement sinon
async function rafraichir() {
  clearTimeout(boucle);
  if (compte()) {
    try { pred = await derniere(); }
    catch (e) { if (!compte()) pred = null; }
    rendre();
    boucle = setTimeout(rafraichir, EN_COURS(pred) ? 6000 : 30000);
  }
}

function tic() {
  if (pred?.status !== "ACTIVE") return;
  const reste = Math.max(0, Math.round((Date.parse(pred.created_at) + pred.prediction_window * 1000 - Date.now()) / 1000));
  const el = $("#prReste");
  if (el) el.textContent = reste ? `Votes ouverts encore ${Math.floor(reste / 60)}:${String(reste % 60).padStart(2, "0")}` : "Votes en train de fermer…";
  if (!reste && !occupe) { occupe = true; setTimeout(() => { occupe = false; rafraichir(); }, 2000); }
}

async function action(f, ok) {
  if (occupe) return;
  occupe = true; rendre(true);
  try { const r = await f(); if (r) pred = r; if (ok) toast(ok); }
  catch (e) { toast(e.message, true); }
  finally { occupe = false; await rafraichir(); rendre(true); }
}

// Double appui pour ce qui ne se rattrape pas (valider, annuler)
let arme = null;
function confirmer(b, texte) {
  if (arme && arme.b === b) { clearTimeout(arme.t); arme = null; return true; }
  if (arme) { arme.b.textContent = arme.txt; arme.b.classList.remove("arme"); clearTimeout(arme.t); }
  arme = { b, txt: b.textContent, t: setTimeout(() => { b.textContent = arme?.txt ?? b.textContent; b.classList.remove("arme"); arme = null; }, 3500) };
  b.textContent = texte; b.classList.add("arme");
  return false;
}

function clic(ev) {
  const b = ev.target.closest("[data-pr]");
  if (!b || b.disabled) return;
  const c = ctx(); const m = c?.m;
  switch (b.dataset.pr) {
    case "connecter": connecter(); break;
    case "deconnecter": deconnecter(); pred = null; rendre(true); toast("Twitch déconnecté de cet appareil"); break;
    case "lancer": {
      if (!m) return;
      const titre = ($("#prTitre")?.value || titreDefaut(m)).trim();
      const issues = [($("#prA")?.value || nomIssue(m.A)).trim(), ($("#prB")?.value || nomIssue(m.B)).trim()];
      const min = Number($("#prDuree")?.value || P.dureeMin) || 20;
      if (!titre || issues.some((x) => !x)) { toast("Titre et noms des deux issues obligatoires", true); return; }
      action(() => lancer(titre, issues, min * 60), "Prédiction lancée sur Twitch");
      break;
    }
    case "fermer": action(() => fermer(pred.id), "Votes fermés"); break;
    case "annuler": if (confirmer(b, "Rembourser tout le monde ? Appuie encore")) action(() => annuler(pred.id), "Prédiction annulée, points rendus"); break;
    case "valider": {
      const o = (pred.outcomes || []).find((x) => x.id === b.dataset.issue);
      if (o && confirmer(b, `${o.title} gagne : appuie encore`)) action(() => valider(pred.id, o.id), `Validé : ${o.title}`);
      break;
    }
    case "masquer": barreMasquee = c?.cleMatch || ""; rendre(true); break;
    case "onglet": document.querySelector('[data-onglet="prono"]')?.click(); break;
  }
}

function votes(p) {
  const tot = (p.outcomes || []).reduce((s, o) => s + (o.channel_points || 0), 0);
  return (p.outcomes || []).map((o) => {
    const pc = tot ? Math.round((o.channel_points || 0) / tot * 100) : 0;
    const gagne = p.winning_outcome_id === o.id;
    return `<div class="pr-issue${gagne ? " gagne" : ""}"><div class="pr-l"><b>${esc(o.title)}</b><span>${o.users || 0} votant${(o.users || 0) > 1 ? "s" : ""} · ${(o.channel_points || 0).toLocaleString("fr-FR")} pts · ${pc} %</span></div>
      <div class="pr-jauge"><i style="width:${pc}%;background:${o.color === "PINK" ? "#F45BA8" : "#3B82F6"}"></i></div></div>`;
  }).join("");
}

// Appelé par le contrôle à chaque changement (score, match) ; force = tout redessiner
export function rendre(force = false) {
  const c = ctx(); const m = c?.m;
  const cpt = compte();
  const cle = JSON.stringify([configure(), cpt?.login, pred?.id, pred?.status, m && [m.A.nom, m.B.nom, m.A.court, m.B.court], occupe]);
  if (force || cle !== cleRendu) { cleRendu = cle; $("#pProno").innerHTML = htmlPanneau(m, cpt); }
  else if (EN_COURS(pred) && $("#prVotes")) $("#prVotes").innerHTML = votes(pred);
  rendreBarre(c, cpt);
  tic();
}

function htmlPanneau(m, cpt) {
  if (!configure()) return `<h3 class="pr-t">Prédictions Twitch</h3>
    <p class="aide">Pas encore réglé. Une seule fois :</p>
    <ol class="aide pr-etapes">
      <li>Sur <b>dev.twitch.tv</b> › Console › Applications › <b>Enregistrer</b> (catégorie « Website Integration », client « Public »).</li>
      <li>OAuth Redirect URL : <code>${esc(adresseRetour())}</code></li>
      <li>Copie le <b>Client ID</b> dans <code>config.js</code> › <code>predictions.clientId</code>, puis recharge le contrôle.</li>
    </ol>`;
  if (!cpt) return `<h3 class="pr-t">Prédictions Twitch</h3>
    <p class="aide">Connecte ta chaîne sur cet appareil (une fois, environ 60 jours). Twitch demande seulement le droit de gérer les prédictions.</p>
    <button class="btn plein" type="button" data-pr="connecter">Connecter Twitch</button>`;
  const tete = `<div class="pr-tete"><span>Connecté : <b>${esc(cpt.login)}</b></span><button class="btn petit" type="button" data-pr="deconnecter">Déconnecter</button></div>`;
  const dis = occupe ? " disabled" : "";
  if (EN_COURS(pred)) {
    const actif = pred.status === "ACTIVE";
    const choix = pred.outcomes || [];
    return `${tete}<h3 class="pr-t">${esc(pred.title)}</h3>
      <p class="pr-etat ${actif ? "on" : ""}" id="prReste">${actif ? "Votes ouverts" : "Votes fermés · à valider en fin de match"}</p>
      <div id="prVotes">${votes(pred)}</div>
      <div class="pr-btns">
        ${actif ? `<button class="btn" type="button" data-pr="fermer"${dis}>Fermer les votes maintenant</button>` : ""}
        ${choix.map((o) => `<button class="btn plein" type="button" data-pr="valider" data-issue="${esc(o.id)}"${dis}>Valider : ${esc(o.title)}</button>`).join("")}
        <button class="btn danger" type="button" data-pr="annuler"${dis}>Annuler et rembourser</button>
      </div>
      <p class="aide">Valider donne les points aux bons pronostics ; ça ne se rattrape pas (double appui).</p>`;
  }
  const der = pred && pred.status === "RESOLVED" ? `Dernière : « ${esc(pred.title)} » → ${esc(pred.outcomes?.find((o) => o.id === pred.winning_outcome_id)?.title || "?")}`
    : pred && pred.status === "CANCELED" ? `Dernière : « ${esc(pred.title)} » annulée (points rendus)` : "";
  if (!m) return `${tete}<p class="aide">Aucun match en direct.</p>${der ? `<p class="aide">${der}</p>` : ""}`;
  const durees = [5, 10, 15, 20, 25, 30];
  if (!durees.includes(P.dureeMin)) durees.push(P.dureeMin);
  return `${tete}<h3 class="pr-t">Lancer une prédiction</h3>
    <label class="champ"><span>Question (45 caractères max)</span><input type="text" id="prTitre" maxlength="45" value="${esc(titreDefaut(m))}"></label>
    <div class="pr-2"><label class="champ"><span>Issue bleue</span><input type="text" id="prA" maxlength="25" value="${esc(nomIssue(m.A))}"></label>
      <label class="champ"><span>Issue rose</span><input type="text" id="prB" maxlength="25" value="${esc(nomIssue(m.B))}"></label></div>
    <label class="champ"><span>Votes ouverts pendant</span><select id="prDuree">${durees.sort((a, b) => a - b).map((d) => `<option value="${d}"${d === P.dureeMin ? " selected" : ""}>${d} min</option>`).join("")}</select></label>
    <button class="btn plein" type="button" data-pr="lancer"${dis}>Lancer la prédiction</button>
    <p class="aide">Les spectateurs parient leurs points de chaîne dans le chat Twitch. À la fin du match, un double appui valide l'équipe gagnante.</p>
    ${der ? `<p class="aide">${der}</p>` : ""}`;
}

// Barre sous l'antisèche : lancer pendant l'échauffement, valider en fin de match
function rendreBarre(c, cpt) {
  const barre = $("#barreProno");
  const m = c?.m;
  let html = "";
  if (cpt && m && !occupe) {
    if (EN_COURS(pred) && c.e.fini) {
      const o = issueDe(pred, c.e.gagnant, m);
      html = o ? `<span class="pr-txt">Prono « ${esc(pred.title)} »</span>
        <button class="btn plein" type="button" data-pr="valider" data-issue="${esc(o.id)}">Valider : ${esc(o.title)} gagne</button>
        <button class="btn petit" type="button" data-pr="onglet">Autre choix</button>`
        : `<span class="pr-txt">Prono « ${esc(pred.title)} » à valider (noms différents du match)</span><button class="btn petit" type="button" data-pr="onglet">Voir</button>`;
    } else if (!EN_COURS(pred) && !(c.points || "").length && barreMasquee !== c.cleMatch) {
      html = `<span class="pr-txt">Échauffement · prono « ${esc(titreDefaut(m))} » · ${P.dureeMin} min</span>
        <button class="btn plein" type="button" data-pr="lancer">Lancer</button>
        <button class="btn petit" type="button" data-pr="onglet">Modifier</button>
        <button class="btn petit" type="button" data-pr="masquer" aria-label="Masquer">✕</button>`;
    } else if (pred?.status === "ACTIVE") {
      html = `<span class="pr-txt" id="prResteBarre">Prono en cours · « ${esc(pred.title)} »</span><button class="btn petit" type="button" data-pr="onglet">Voir</button>`;
    }
  }
  if (barre.dataset.html !== html) { barre.dataset.html = html; barre.innerHTML = html; }
  barre.hidden = !html;
}
