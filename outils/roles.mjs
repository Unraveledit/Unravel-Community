// Met badges.json (« [role] ») ou profils.json (« [profil] ») à jour. Lancé seulement quand le propriétaire du dépôt ouvre ou valide la demande.
// Rien de la demande n'est exécuté : on lit un petit bloc JSON, on vérifie chaque valeur, on écrit la liste.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const Profil = /^UNR-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/, Discord = /^\d{15,22}$/, Id = /^[a-z0-9-]{1,24}$/;
const Icones = ['Crown', 'Shield', 'Check', 'Film', 'Trophy', 'Gem', 'Bolt', 'Heart', 'Star', 'Flame'];
const Fournis = ['fondateur', 'equipe', 'verifie', 'createur', 'legende', 'vip', 'testeur', 'soutien', 'ami'];
const texte = (v, max) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim().slice(0, max) : '';

export function appliquer(liste, corps) {
  const bloc = /```json\s*([\s\S]{1,20000}?)```/.exec(corps ?? '');
  if (!bloc) throw new Error('demande sans contenu');
  const d = JSON.parse(bloc[1]);
  if (liste.format !== 'unravel-badges' || liste.version !== 1) throw new Error('liste inconnue');
  for (const k of ['profils', 'createurs', 'discord']) liste[k] = Object.assign(Object.create(null), liste[k]);
  liste.badges ??= [];
  for (const n of (Array.isArray(d.nouveaux) ? d.nouveaux : []).slice(0, 20)) {
    const nom = texte(n?.nom, 24), couleur = String(n?.couleur ?? '');
    if (!Id.test(n?.id ?? '') || Fournis.includes(n.id) || !nom || !/^#[0-9a-fA-F]{6}$/.test(couleur) || !Icones.includes(n.icone)) throw new Error('rôle invalide');
    const role = { id: n.id, nom, couleur, icone: n.icone }, i = liste.badges.findIndex(b => b.id === n.id);
    if (i >= 0) liste.badges[i] = role; else if (liste.badges.length < 60) liste.badges.push(role); else throw new Error('trop de rôles');
  }
  const qui = String(d.qui ?? '').trim();
  if (qui) {
    if (!Profil.test(qui) && !Discord.test(qui)) throw new Error('code invalide');
    const connus = new Set([...Fournis, ...liste.badges.map(b => b.id)]);
    const roles = [...new Set((Array.isArray(d.roles) ? d.roles : []).map(String))].slice(0, 12);
    if (roles.some(r => !connus.has(r))) throw new Error('rôle inconnu');
    const poser = (ou, cle) => { if (roles.length) ou[cle] = roles; else delete ou[cle]; };
    poser(Discord.test(qui) ? liste.discord : liste.profils, qui);
    const createur = texte(d.createur, 40);
    if (createur) poser(liste.createurs, createur);
  } else if (!liste.badges.length) throw new Error('demande vide');
  return liste;
}

const Noms = { effet: /^[A-Za-z]{1,16}$/, contour: /^[A-Za-z]{1,16}$/, couleur: /^[A-Za-z]{1,16}$/, decor: /^[A-Za-z]{1,16}$/, affiche: /^[A-Za-z]{1,16}$/ };

/** Un profil public. Le code reste lié au compte GitHub qui l'a publié en premier : seule une empreinte est gardée. */
export function publier(liste, corps, auteur, proprietaire) {
  const bloc = /```json\s*([\s\S]{1,20000}?)```/.exec(corps ?? '');
  if (!bloc) throw new Error('demande sans contenu');
  const d = JSON.parse(bloc[1]);
  if (liste.format !== 'unravel-profils' || liste.version !== 1) throw new Error('liste inconnue');
  liste.profils = Object.assign(Object.create(null), liste.profils);
  if (!Profil.test(d.code ?? '')) throw new Error('code invalide');
  const cle = createHash('sha256').update(d.code + '\n' + String(auteur).toLowerCase()).digest('hex').slice(0, 24), ancien = liste.profils[d.code];
  if (ancien && ancien.cle !== cle && auteur !== proprietaire) throw new Error('ce code appartient à un autre compte');
  if (d.retirer === true) { delete liste.profils[d.code]; return liste; }
  const nom = texte(d.nom, 24);
  if (!nom) throw new Error('pseudo manquant');
  if (!ancien && Object.keys(liste.profils).length >= 5000) throw new Error('liste pleine');
  const p = { nom, bio: texte(d.bio, 160), cle: ancien?.cle ?? cle };
  for (const [k, forme] of Object.entries(Noms)) if (forme.test(d[k] ?? '')) p[k] = d[k];
  liste.profils[d.code] = p;
  return liste;
}

function ecrire() {
  const profil = (process.env.TITRE ?? '').startsWith('[profil]'), f = profil ? 'profils.json' : 'badges.json';
  const liste = JSON.parse(fs.readFileSync(f, 'utf8'));
  fs.writeFileSync(f, JSON.stringify(profil ? publier(liste, process.env.DEMANDE, process.env.AUTEUR, process.env.PROPRIETAIRE) : appliquer(liste, process.env.DEMANDE), null, 2) + '\n');
}

if (process.env.DEMANDE !== undefined) {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8' });
  if (!process.env.GITHUB_ACTIONS) ecrire();
  else {
    git('config', 'user.name', 'Unravel'); git('config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com');
    // Deux demandes peuvent arriver ensemble : on repart de la liste la plus récente, et on recommence si une autre est passée avant.
    for (let essai = 1; ; essai++) {
      git('fetch', '--depth=1', 'origin', 'main'); git('reset', '--hard', 'origin/main');
      ecrire();
      if (!git('status', '--porcelain', 'badges.json', 'profils.json').trim()) break;
      git('add', 'badges.json', 'profils.json'); git('commit', '-m', 'Rôles et profils');
      try { git('push', 'origin', 'HEAD:main'); break; } catch (e) { if (essai >= 6) throw e; await new Promise(r => setTimeout(r, 1000 * essai)); }
    }
  }
  console.log('liste à jour');
}
