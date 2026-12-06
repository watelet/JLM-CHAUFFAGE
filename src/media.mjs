// The build supplies measured dimensions and responsive, content-addressed images.
// Original dimensions are only a fallback for rendering the checked-in content.
let index = new Map();
export const safeMediaPath = value => typeof value === 'string'
  && /^\/assets\/(?:uploads\/)?[a-zA-Z0-9][a-zA-Z0-9_.-]*\.(?:jpe?g|png|webp)$/i.test(value)
  && !value.includes('..');
const safeGeneratedPath = value => typeof value === 'string'
  && /^\/assets\/generated\/[a-zA-Z0-9][a-zA-Z0-9_-]*-[a-f0-9]{16}-[1-9]\d{0,3}\.webp$/.test(value);
const dimensionsValid = image => [image.width, image.height].every(n => Number.isInteger(n) && n > 0) && image.width * image.height <= 40_000_000;
function validateVariants(image, generated) {
  if (image.srcset === undefined && !generated) return;
  if (!Array.isArray(image.srcset) || !image.srcset.length) throw Error('Déclinaisons responsives manquantes ou invalides.');
  let previous = 0;
  for (const variant of image.srcset) {
    if (!(generated ? safeGeneratedPath(variant?.src) : safeMediaPath(variant?.src)) || !Number.isInteger(variant.width) || variant.width <= previous || variant.width > image.width) throw Error('Déclinaison responsive non autorisée.');
    previous = variant.width;
  }
  if (generated && (image.srcset.at(-1).src !== image.src || image.srcset.at(-1).width !== image.width)) throw Error('Image principale incohérente avec ses déclinaisons.');
}
export function setMediaIndex(value) {
  const entries = Object.entries(value);
  for (const [source, image] of entries) {
    if (!safeMediaPath(source) || !image || !safeGeneratedPath(image.src) || !dimensionsValid(image) || image.width > 1600 || image.height > 1600 || image.source !== source) throw Error('Index des images optimisées invalide.');
    validateVariants(image, true);
  }
  index = new Map(entries.map(([source, image]) => [source, {...image, srcset:image.srcset.map(item => ({...item}))}]));
}
export function resolveMedia(image) {
  if (!image || !safeMediaPath(image.src)) throw Error('Image non autorisée : choisir un fichier JPEG, PNG ou WebP de la médiathèque.');
  const measured = index.get(image.src);
  const result = {...image, ...measured};
  if (!dimensionsValid(result)) {
    throw Error(`Image à préparer avant le rendu : ${image.src}`);
  }
  validateVariants(result, Boolean(measured));
  return result;
}
