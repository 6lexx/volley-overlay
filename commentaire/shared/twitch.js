// =============================================================
//  twitch.js — Prédictions Twitch (points de chaîne) depuis le contrôle
//
//  Connexion : flux OAuth « implicite » (pas de serveur, pas de secret).
//  Le jeton reste sur l'appareil qui s'est connecté (localStorage),
//  jamais dans Firebase ni dans le dépôt. Il dure environ 60 jours.
//  Droit demandé : channel:manage:predictions, rien d'autre.
//
//  En mode démo (?demo=1) : Twitch est simulé dans le navigateur.
// =============================================================
import { CFG } from "./outils.js";
import { DEMO } from "./firebase.js";

const CLE_JETON = "commentaire-twitch";
const CLE_RETOUR = "commentaire-twitch-retour";
const CLE_ETAT = "commentaire-twitch-etat";
const CLE_DEMO = "commentaire-twitch-demo";
const SCOPE = "channel:manage:predictions";

export const P = Object.assign({ clientId: "", dureeMin: 20, titre: "" }, CFG.predictions || {});
export const configure = () => DEMO || !!P.clientId;

// Adresse de retour : twitch.html, dans le même dossier que le contrôle.
// Elle doit être enregistrée telle quelle sur dev.twitch.tv.
export const adresseRetour = () => new URL("twitch.html", location.href.split(/[?#]/)[0]).href;

const lire = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
const ecrire = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };

// --- Connexion ------------------------------------------------
export function compte() {
  const j = lire(CLE_JETON);
  if (!j || !j.token || (j.expire && j.expire < Date.now())) return null;
  return j;
}
export function connecter() {
  if (DEMO) { ecrire(CLE_JETON, { token: "demo", id: "1", login: CFG.twitch || "silex62", expire: Date.now() + 60 * 864e5 }); location.reload(); return; }
  const etat = Math.random().toString(36).slice(2) + Date.now().toString(36);
  ecrire(CLE_ETAT, etat);
  ecrire(CLE_RETOUR, location.href);
  const u = new URL("https://id.twitch.tv/oauth2/authorize");
  u.search = new URLSearchParams({ response_type: "token", client_id: P.clientId, redirect_uri: adresseRetour(), scope: SCOPE, state: etat, force_verify: "true" });
  location.href = u.href;
}
export function deconnecter() { ecrire(CLE_JETON, null); }

// Appelé par twitch.html au retour de Twitch
export async function finirConnexion(hash) {
  const h = new URLSearchParams(hash.replace(/^#/, ""));
  const retour = lire(CLE_RETOUR) || "controle.html";
  if (h.get("error")) throw new Error(h.get("error_description") || h.get("error"));
  const token = h.get("access_token");
  if (!token) throw new Error("Twitch n'a pas renvoyé d'autorisation.");
  if (h.get("state") !== lire(CLE_ETAT)) throw new Error("Réponse inattendue (état différent) : recommence depuis le contrôle.");
  const r = await fetch("https://id.twitch.tv/oauth2/validate", { headers: { Authorization: "OAuth " + token } });
  if (!r.ok) throw new Error("Autorisation refusée par Twitch.");
  const v = await r.json();
  if (!(v.scopes || []).includes(SCOPE)) throw new Error("Le droit « prédictions » n'a pas été accordé.");
  ecrire(CLE_JETON, { token, id: v.user_id, login: v.login, expire: v.expires_in ? Date.now() + v.expires_in * 1000 : null });
  ecrire(CLE_ETAT, null); ecrire(CLE_RETOUR, null);
  return retour;
}

// Vérifie que le jeton marche encore (au chargement du contrôle)
export async function verifier() {
  const j = compte();
  if (!j) return null;
  if (DEMO) return j;
  try {
    const r = await fetch("https://id.twitch.tv/oauth2/validate", { headers: { Authorization: "OAuth " + j.token } });
    if (r.status === 401) { deconnecter(); return null; }
    if (r.ok) { const v = await r.json(); j.expire = v.expires_in ? Date.now() + v.expires_in * 1000 : null; ecrire(CLE_JETON, j); }
  } catch {}           // hors ligne : on garde le jeton, on réessaiera
  return j;
}

// --- API Helix --------------------------------------------------
export class ErreurTwitch extends Error {}

async function helix(methode, corps, query = "") {
  const j = compte();
  if (!j) throw new ErreurTwitch("Twitch n'est pas connecté sur cet appareil.");
  if (DEMO) return demo(methode, corps);
  const r = await fetch("https://api.twitch.tv/helix/predictions" + query, {
    method: methode,
    headers: { Authorization: "Bearer " + j.token, "Client-Id": P.clientId, "Content-Type": "application/json" },
    body: corps ? JSON.stringify({ broadcaster_id: j.id, ...corps }) : undefined
  });
  if (r.status === 401) { deconnecter(); throw new ErreurTwitch("Autorisation Twitch expirée : reconnecte-toi."); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErreurTwitch(traduire(d.message || `Erreur Twitch ${r.status}`));
  return d.data?.[0] || null;
}
function traduire(m) {
  if (/channel points/i.test(m)) return "Les points de chaîne ne sont pas activés sur la chaîne.";
  if (/active prediction|already/i.test(m)) return "Une prédiction est déjà en cours sur la chaîne.";
  if (/automod/i.test(m)) return "Twitch a refusé un texte (AutoMod) : change le titre ou les noms.";
  return m;
}

// Dernière prédiction de la chaîne (en cours, fermée ou terminée)
export async function derniere() {
  const j = compte();
  return helix("GET", null, `?broadcaster_id=${encodeURIComponent(j?.id || "")}&first=1`);
}
export const lancer = (titre, issues, secondes) =>
  helix("POST", { title: titre.slice(0, 45), outcomes: issues.map((t) => ({ title: t.slice(0, 25) })), prediction_window: Math.max(30, Math.min(1800, Math.round(secondes))) });
export const fermer = (id) => helix("PATCH", { id, status: "LOCKED" });
export const annuler = (id) => helix("PATCH", { id, status: "CANCELED" });
export const valider = (id, issue) => helix("PATCH", { id, status: "RESOLVED", winning_outcome_id: issue });

// --- Twitch simulé (démo) ---------------------------------------
function demo(methode, corps) {
  let p = lire(CLE_DEMO);
  const maintenant = new Date().toISOString();
  if (p && p.status === "ACTIVE") {
    // de faux votes arrivent, et la fenêtre se ferme toute seule
    const age = (Date.now() - Date.parse(p.created_at)) / 1000;
    p.outcomes.forEach((o, i) => { o.users = Math.floor(age / (3 + i * 2)); o.channel_points = o.users * 250; });
    if (age >= p.prediction_window) { p.status = "LOCKED"; p.locked_at = maintenant; }
    ecrire(CLE_DEMO, p);
  }
  if (methode === "GET") return p;
  if (methode === "POST") {
    if (p && (p.status === "ACTIVE" || p.status === "LOCKED")) throw new ErreurTwitch("Une prédiction est déjà en cours sur la chaîne.");
    p = { id: "demo-" + Date.now(), title: corps.title, status: "ACTIVE", prediction_window: corps.prediction_window, created_at: maintenant, locked_at: null, ended_at: null, winning_outcome_id: null,
      outcomes: corps.outcomes.map((o, i) => ({ id: "o" + i, title: o.title, users: 0, channel_points: 0, color: i ? "PINK" : "BLUE" })) };
    ecrire(CLE_DEMO, p); return p;
  }
  if (methode === "PATCH") {
    if (!p || p.id !== corps.id) throw new ErreurTwitch("Prédiction introuvable.");
    const ok = corps.status === "LOCKED" ? p.status === "ACTIVE" : ["ACTIVE", "LOCKED"].includes(p.status);
    if (!ok) throw new ErreurTwitch("Cette prédiction est déjà terminée.");
    p.status = corps.status;
    if (corps.status === "LOCKED") p.locked_at = maintenant; else p.ended_at = maintenant;
    if (corps.status === "RESOLVED") p.winning_outcome_id = corps.winning_outcome_id;
    ecrire(CLE_DEMO, p); return p;
  }
  return null;
}
