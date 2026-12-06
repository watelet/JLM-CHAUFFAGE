import {readFile, readdir, mkdir, writeFile, lstat, realpath} from 'node:fs/promises';
import {resolve, dirname, basename, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {safeMediaPath} from '../src/media.mjs';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const maxBytes = 20 * 1024 * 1024;
const maxPixels = 40_000_000;
const digest = value => createHash('sha256').update(value).digest('hex');

export function collectMediaReferences(value, refs = new Map()) {
  if (Array.isArray(value)) for (const item of value) collectMediaReferences(item, refs);
  else if (value && typeof value === 'object') {
    if (Object.hasOwn(value, 'src')) {
      if (!safeMediaPath(value.src)) throw Error(`Chemin de média non autorisé : ${String(value.src)}`);
      const current = refs.get(value.src) || {contain: false};
      refs.set(value.src, {contain: current.contain || value.fit === 'contain'});
    }
    for (const child of Object.values(value)) collectMediaReferences(child, refs);
  }
  return refs;
}

async function contentFiles(directory) {
  const stat = await lstat(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Dossier de contenu non régulier.');
  const files = [];
  for (const entry of await readdir(directory, {withFileTypes: true})) {
    if (entry.isSymbolicLink()) throw Error('Lien symbolique refusé dans le contenu.');
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) files.push(...await contentFiles(path));
    else if (entry.isFile() && entry.name.endsWith('.json')) files.push(path);
  }
  return files;
}

async function sourceFor(src, rootDir) {
  const relative = src.slice('/assets/'.length);
  for (const directory of ['src/assets', 'design/accueil/assets']) {
    const base = resolve(rootDir, directory), path = resolve(base, relative);
    if (!path.startsWith(base + sep)) throw Error('Chemin de média hors du dossier autorisé.');
    try {
      const baseStat = await lstat(base);
      const directoryStat = await lstat(dirname(path));
      if (!baseStat.isDirectory() || baseStat.isSymbolicLink() || !directoryStat.isDirectory() || directoryStat.isSymbolicLink()) throw Error(`Dossier média non régulier : ${src}`);
      const canonicalBase = await realpath(base);
      const stat = await lstat(path);
      if (!stat.isFile() || stat.isSymbolicLink() || !(await realpath(path)).startsWith(canonicalBase + sep)) throw Error(`Fichier média non régulier : ${src}`);
      if (!stat.size || stat.size > maxBytes) throw Error(`Image trop volumineuse : ${src} (maximum 20 Mo).`);
      return path;
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  throw Error(`Image absente de la médiathèque : ${src}`);
}

export async function optimizeImage({source, sourceUrl, outputDir, contain = false}) {
  if (!safeMediaPath(sourceUrl)) throw Error('Chemin de média non autorisé.');
  const stat = await lstat(source);
  if (!stat.isFile() || stat.isSymbolicLink()) throw Error('Fichier média non régulier.');
  if (!stat.size || stat.size > maxBytes) throw Error('Image vide ou supérieure à 20 Mo.');
  const data = await readFile(source);
  if (!data.length || data.length > maxBytes) throw Error('Image vide ou supérieure à 20 Mo.');
  // Reject unsupported file signatures before invoking any image decoder.
  const isJpeg = data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  const isPng = data.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const isWebp = data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP';
  if (!isJpeg && !isPng && !isWebp) throw Error('Image non prise en charge : utiliser une photo JPEG, PNG ou WebP non animée.');
  // Some PNG decoders expose only the first APNG frame. Detect its declared
  // animation chunk as well, so publication never silently drops animation.
  if (isPng) for (let offset = 8; offset + 12 <= data.length;) {
    const length = data.readUInt32BE(offset);
    if (length > data.length - offset - 12) throw Error('Image PNG tronquée.');
    if (data.toString('ascii', offset + 4, offset + 8) === 'acTL') throw Error('Image animée non prise en charge.');
    offset += length + 12;
  }
  const options = {limitInputPixels: maxPixels, failOn: 'warning'};
  const metadata = await sharp(data, options).metadata();
  if (!['jpeg', 'png', 'webp'].includes(metadata.format) || (metadata.pages || 1) !== 1) {
    throw Error('Image non prise en charge : utiliser une photo JPEG, PNG ou WebP non animée.');
  }
  const rotated = [5, 6, 7, 8].includes(metadata.orientation);
  const width = rotated ? metadata.height : metadata.width;
  const height = rotated ? metadata.width : metadata.height;
  if (!width || !height || width * height > maxPixels) throw Error('Dimensions d’image non prises en charge (maximum 40 mégapixels).');
  const largest = Math.min(width, 1600);
  const widths = [...new Set([360, 640, 960, largest].filter(w => w <= largest))].sort((a,b) => a-b);
  const name = basename(sourceUrl).replace(/\.[^.]+$/, '').slice(0, 24).replace(/[^a-zA-Z0-9_-]/g, '-');
  await mkdir(outputDir, {recursive: true});
  const variants = [];
  for (const target of widths) {
    // autoOrient preserves the photo orientation; no crop or enlargement is performed.
    const {data: encoded, info} = await sharp(data, options).autoOrient()
      .resize({width: target, height: 1600, fit: 'inside', withoutEnlargement: true})
      .webp(contain && (metadata.format === 'png' || metadata.hasAlpha) ? {lossless: true, effort: 4} : {quality: 84, alphaQuality: 100, effort: 4})
      .toBuffer({resolveWithObject: true});
    // The address follows the actual output bytes, including codec changes.
    // Portraits can reach the height limit at more than one candidate width.
    if (variants.some(item => item.width === info.width)) continue;
    const file = `${name}-${digest(encoded).slice(0, 16)}-${info.width}.webp`;
    await writeFile(resolve(outputDir, file), encoded, {mode: 0o644});
    variants.push({src: `/assets/generated/${file}`, width: info.width, height: info.height, bytes: info.size});
  }
  const last = variants.at(-1);
  return {src: last.src, width: last.width, height: last.height,
    srcset: variants.map(({src, width}) => ({src, width})), source: sourceUrl,
    original: {width, height, bytes: data.length}, variants};
}

export async function prepareMedia({rootDir = projectRoot, outputDir}) {
  if (!outputDir) throw Error('Dossier de sortie des médias requis.');
  const references = new Map();
  for (const file of await contentFiles(resolve(rootDir, 'src/content'))) {
    collectMediaReferences(JSON.parse(await readFile(file, 'utf8')), references);
  }
  const index = {};
  for (const [src, options] of [...references].sort(([a],[b]) => a.localeCompare(b))) {
    index[src] = await optimizeImage({source: await sourceFor(src, rootDir), sourceUrl: src, outputDir, ...options});
  }
  return index;
}
