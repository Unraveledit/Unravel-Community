#!/usr/bin/env node
// node outils/ajouter.mjs création.absproj [nom-court]
// Vérifie un paquet communautaire d'Unravel, le range dans le dépôt, sort sa miniature et met index.json à jour.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const depot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const stop = (m) => { console.error('Refusé : ' + m); process.exit(1); };
const [, , source, voulu] = process.argv;
if (!source) stop('donne le chemin du fichier .absproj');
const octets = readFileSync(source);
if (octets.length > 20 * 2 ** 20) stop('le paquet dépasse 20 Mo');

/** Lecture simple d'un zip : nom -> contenu. */
function zip(b) {
  let fin = b.length - 22;
  while (fin >= 0 && b.readUInt32LE(fin) !== 0x06054b50) fin--;
  if (fin < 0) stop('ce fichier n\'est pas un paquet Unravel');
  const fichiers = new Map();
  let p = b.readUInt32LE(fin + 16);
  for (let i = 0; i < b.readUInt16LE(fin + 10); i++) {
    const [methode, taille, pleine, n, e, c, debut] = [b.readUInt16LE(p + 10), b.readUInt32LE(p + 20), b.readUInt32LE(p + 24), b.readUInt16LE(p + 28), b.readUInt16LE(p + 30), b.readUInt16LE(p + 32), b.readUInt32LE(p + 42)];
    const nom = b.toString('utf8', p + 46, p + 46 + n);
    if (nom.includes('..') || nom.startsWith('/') || nom.includes('\\')) stop('chemin interdit dans le paquet : ' + nom);
    if (/\.(exe|dll|bat|cmd|ps1|js|vbs|scr|com|msi|jar|lnk)$/i.test(nom)) stop('le paquet contient un programme : ' + nom);
    fichiers.set(nom, () => {
      const at = debut + 30 + b.readUInt16LE(debut + 26) + b.readUInt16LE(debut + 28), brut = b.subarray(at, at + taille);
      return methode === 0 ? brut : inflateRawSync(brut, { maxOutputLength: Math.max(1, Math.min(pleine, 64 * 2 ** 20)) });
    });
    p += 46 + n + e + c;
  }
  return fichiers;
}

const paquet = zip(octets);
if (!paquet.has('manifest.json') || !paquet.has('project.xml')) stop('il manque manifest.json ou project.xml');
const infos = JSON.parse(paquet.get('manifest.json')().toString('utf8')).community;
if (!infos) stop('ce projet n\'a pas été exporté pour la communauté (titre, auteur et accord manquants)');
const texte = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);
const titre = texte(infos.title, 80), auteur = texte(infos.creator, 80);
if (!titre) stop('pas de titre');
if (!auteur) stop('pas de pseudo');
const nom = (voulu ?? titre).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
if (!nom) stop('donne un nom court, par exemple : transition-eclair');

const prereglage = infos.kind === 'preset', dossier = prereglage ? 'presets' : 'bundles', kind = prereglage ? 'preset' : 'bundle';
const index = JSON.parse(readFileSync(join(depot, 'index.json'), 'utf8'));
const ancien = index.items.find((x) => x.kind === kind && x.name === nom);
if (ancien && ancien.creator !== auteur) stop(`« ${nom} » existe déjà, de ${ancien.creator}. Choisis un autre nom court.`);
mkdirSync(join(depot, dossier, nom), { recursive: true });
const fichier = `${dossier}/${nom}/${nom}.absproj`;
writeFileSync(join(depot, fichier), octets);
const fiche = {
  kind, name: nom, title: titre, creator: auteur, description: texte(infos.description, 500),
  tags: (Array.isArray(infos.tags) ? infos.tags : []).map((t) => texte(t, 30)).filter(Boolean).slice(0, 8),
  added: ancien?.added ?? new Date().toISOString().replace(/\.\d+Z$/, 'Z'), file: fichier, bytes: octets.length,
  sha256: createHash('sha256').update(octets).digest('hex'),
};
if (!prereglage) {
  Object.assign(fiche, { width: infos.width | 0, height: infos.height | 0, lengthMs: infos.lengthMs | 0 });
  const mini = paquet.get('community/thumb.webp')?.();
  if (mini?.toString('latin1', 0, 4) === 'RIFF' && mini.toString('latin1', 8, 12) === 'WEBP') {
    fiche.thumbnail = `${dossier}/${nom}/thumb.webp`;
    writeFileSync(join(depot, fiche.thumbnail), mini);
  }
}
index.items = [fiche, ...index.items.filter((x) => x !== ancien)];
writeFileSync(join(depot, 'index.json'), JSON.stringify(index, null, 2) + '\n');
console.log(`${ancien ? 'Mis à jour' : 'Ajouté'} : ${titre}, par ${auteur} (${fichier})`);
if (existsSync(join(depot, '.git'))) console.log('Il reste à envoyer les changements sur GitHub.');
