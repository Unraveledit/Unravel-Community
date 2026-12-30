// Met badges.json à jour d'après une demande « [role] » ouverte par le propriétaire du dépôt.
// Rien de la demande n'est exécuté : on lit un petit bloc JSON, on vérifie chaque valeur, on écrit la liste.
import fs from 'node:fs';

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

if (process.env.DEMANDE !== undefined) {
  const f = 'badges.json';
  fs.writeFileSync(f, JSON.stringify(appliquer(JSON.parse(fs.readFileSync(f, 'utf8')), process.env.DEMANDE), null, 2) + '\n');
  console.log('liste à jour');
}
