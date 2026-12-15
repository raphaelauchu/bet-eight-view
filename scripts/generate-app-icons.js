#!/usr/bin/env node
// ===================== Generateur des icones de l'app (15 decembre 2026) =====================
// Corrige le bug des icones macOS affichees en carre noir PLEIN (plutot qu'en carre arrondi,
// style Big Sur, avec une marge transparente) une fois Betrics installee en PWA depuis Chrome
// sur Mac. Regenere TOUTES les icones a partir d'une seule image source deja existante,
// public/logo512.png (le "B" orange sur fond noir, deja carree 512x512, fond plein cadre) --
// jamais de deformation : la source est carree, chaque sortie l'est aussi, un redimensionnement
// uniforme suffit.
//
// Usage : node scripts/generate-app-icons.js (ou npm run generate-icons)
// Dependance : sharp (devDependency, voir package.json).
//
// Produit dans public/icons/ :
//   - icon-192/256/384/512/1024.png : style macOS -- canevas transparent, carre noir arrondi
//     occupant ~80% du canevas (marge transparente ~10% de chaque cote), rayon de coin ~22% de
//     CE carre interieur (pas du canevas entier) -- a 1024px ca donne un rayon ~180px, tres
//     proche du gabarit Big Sur officiel d'Apple (~185px/1024px). purpose "any" dans le manifest.
//     Le logo est recadre (LOGO_ZOOM) pour occuper ~60-65% du carre noir, pas seulement les
//     ~57% qu'il occupe nativement dans public/logo512.png.
//   - maskable-512.png : fond noir PLEIN jusqu'aux bords (aucune transparence, le systeme
//     applique son propre decoupage), logo dans une zone sure centrale de ~60% du canevas.
//     Genere mais PLUS reference dans le manifest (Chrome macOS la choisissait en priorite sur
//     les icones "any" arrondies, ramenant le carre noir plein avec coins droits au Launchpad) --
//     fichier garde dans public/icons/ pour un usage futur eventuel.
//   - apple-touch-icon.png (180px) : carre PLEIN sans transparence ni arrondi (iOS applique deja
//     son propre masque + brillant), logo centre avec une legere marge. Ecrit aussi a la racine
//     de public/ (public/apple-touch-icon.png) : repli que Safari/iOS cherchent par defaut meme
//     sans balise <link>, en plus de public/icons/apple-touch-icon.png reference par index.html.
// Et a la racine de public/ :
//   - favicon.ico : regenere a partir de la meme source (32px), encode en ICO minimal (un seul
//     PNG embarque -- format accepte par tous les navigateurs modernes depuis longtemps, aucune
//     dependance supplementaire necessaire pour l'encoder).

const path = require('path');
const fs = require('fs');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const MASTER = path.join(ROOT, 'public', 'logo512.png');
const ICONS_DIR = path.join(ROOT, 'public', 'icons');

const BLACK_RGBA = { r: 0, g: 0, b: 0, alpha: 1 };
const TRANSPARENT_RGBA = { r: 0, g: 0, b: 0, alpha: 0 };

const ANY_SIZES = [192, 256, 384, 512, 1024];
const INNER_RATIO = 0.8; // le carre noir arrondi occupe 80% du canevas (marge transparente ~10% de chaque cote)
const RADIUS_RATIO = 0.22; // rayon de coin relatif a la taille du carre INTERIEUR (pas du canevas)
// Dans public/logo512.png, le logo ("B") ne remplit que ~57% du cadre source (mesure via sharp
// .trim()). Sans correction, une fois replace dans le carre interieur arrondi, il parait trop
// petit. LOGO_ZOOM recadre le centre du master avant redimensionnement pour que le logo occupe
// ~62% du carre noir (zone cible 60-65% demandee).
const LOGO_ZOOM = 1.1;
const MASKABLE_SIZE = 512;
const MASKABLE_SAFE_RATIO = 0.6; // le logo occupe ~60% du canevas maskable (zone sure)
const APPLE_TOUCH_SIZE = 180;
const APPLE_TOUCH_CONTENT_RATIO = 0.86; // legere marge -- iOS applique deja son propre masque/brillant
const FAVICON_SIZE = 32;

function roundedSquareMaskSvg(size, radius) {
  return Buffer.from(
    `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="#fff"/>
    </svg>`
  );
}

// Recadre le centre du master (fond noir plein) pour agrandir le logo d'un facteur LOGO_ZOOM
// avant de le placer dans le carre interieur arrondi des icones "any".
async function zoomMaster() {
  const { width, height } = await sharp(MASTER).metadata();
  const cropWidth = Math.round(width / LOGO_ZOOM);
  const cropHeight = Math.round(height / LOGO_ZOOM);
  const left = Math.round((width - cropWidth) / 2);
  const top = Math.round((height - cropHeight) / 2);
  return sharp(MASTER).extract({ left, top, width: cropWidth, height: cropHeight }).toBuffer();
}

async function buildAnyIcon(size) {
  const innerSize = Math.round(size * INNER_RATIO);
  const radius = Math.round(innerSize * RADIUS_RATIO);
  const offset = Math.round((size - innerSize) / 2);

  const mask = roundedSquareMaskSvg(innerSize, radius);
  const zoomedLogo = await zoomMaster();
  const resizedLogo = await sharp(zoomedLogo).resize(innerSize, innerSize, { fit: 'fill' }).toBuffer();
  const roundedInner = await sharp(resizedLogo)
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();

  const outPath = path.join(ICONS_DIR, `icon-${size}.png`);
  await sharp({ create: { width: size, height: size, channels: 4, background: TRANSPARENT_RGBA } })
    .composite([{ input: roundedInner, left: offset, top: offset }])
    .png()
    .toFile(outPath);
  return outPath;
}

async function buildMaskableIcon() {
  const safeSize = Math.round(MASKABLE_SIZE * MASKABLE_SAFE_RATIO);
  const offset = Math.round((MASKABLE_SIZE - safeSize) / 2);
  const resizedLogo = await sharp(MASTER).resize(safeSize, safeSize, { fit: 'fill' }).toBuffer();

  const outPath = path.join(ICONS_DIR, 'maskable-512.png');
  await sharp({ create: { width: MASKABLE_SIZE, height: MASKABLE_SIZE, channels: 4, background: BLACK_RGBA } })
    .composite([{ input: resizedLogo, left: offset, top: offset }])
    .flatten({ background: BLACK_RGBA }) // jamais de transparence sur une icone maskable
    .png()
    .toFile(outPath);
  return outPath;
}

async function buildAppleTouchIcon() {
  const contentSize = Math.round(APPLE_TOUCH_SIZE * APPLE_TOUCH_CONTENT_RATIO);
  const offset = Math.round((APPLE_TOUCH_SIZE - contentSize) / 2);
  const resizedLogo = await sharp(MASTER).resize(contentSize, contentSize, { fit: 'fill' }).toBuffer();

  const buffer = await sharp({ create: { width: APPLE_TOUCH_SIZE, height: APPLE_TOUCH_SIZE, channels: 4, background: BLACK_RGBA } })
    .composite([{ input: resizedLogo, left: offset, top: offset }])
    .flatten({ background: BLACK_RGBA }) // carre plein, pas de coins arrondis -- iOS applique son propre masque
    .png()
    .toBuffer();

  const outIcons = path.join(ICONS_DIR, 'apple-touch-icon.png');
  const outRoot = path.join(ROOT, 'public', 'apple-touch-icon.png');
  fs.writeFileSync(outIcons, buffer);
  fs.writeFileSync(outRoot, buffer);
  return [outIcons, outRoot];
}

// ICO minimal contenant un seul PNG -- format "PNG-in-ICO" accepte par tous les navigateurs
// modernes depuis longtemps (Chrome, Firefox, Safari, Edge), aucune dependance supplementaire
// necessaire pour encoder un bitmap ICO legacy classique.
function wrapPngAsIco(pngBuffer, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserve
  header.writeUInt16LE(1, 2); // type = icone
  header.writeUInt16LE(1, 4); // nombre d'images

  const entry = Buffer.alloc(16);
  entry.writeUInt8(size >= 256 ? 0 : size, 0); // largeur (0 = 256px)
  entry.writeUInt8(size >= 256 ? 0 : size, 1); // hauteur
  entry.writeUInt8(0, 2); // palette (aucune)
  entry.writeUInt8(0, 3); // reserve
  entry.writeUInt16LE(1, 4); // plans couleur
  entry.writeUInt16LE(32, 6); // bits par pixel
  entry.writeUInt32LE(pngBuffer.length, 8); // taille des donnees de l'image
  entry.writeUInt32LE(header.length + entry.length, 12); // offset des donnees de l'image

  return Buffer.concat([header, entry, pngBuffer]);
}

async function buildFavicon() {
  const png = await sharp(MASTER).resize(FAVICON_SIZE, FAVICON_SIZE, { fit: 'fill' }).png().toBuffer();
  const ico = wrapPngAsIco(png, FAVICON_SIZE);
  const outPath = path.join(ROOT, 'public', 'favicon.ico');
  fs.writeFileSync(outPath, ico);
  return outPath;
}

async function main() {
  if (!fs.existsSync(MASTER)) {
    throw new Error(`Image source introuvable : ${MASTER}`);
  }
  fs.mkdirSync(ICONS_DIR, { recursive: true });

  const written = [];
  for (const size of ANY_SIZES) {
    // eslint-disable-next-line no-await-in-loop
    written.push(await buildAnyIcon(size));
  }
  written.push(await buildMaskableIcon());
  written.push(...(await buildAppleTouchIcon()));
  written.push(await buildFavicon());

  console.log('Icones generees :');
  written.forEach(p => console.log(' -', path.relative(ROOT, p)));
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
