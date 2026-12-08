// Published imports keep their repository path in content. Only their measured,
// optimized derivatives are public; Decap's in-memory draft assets take priority.
const sourcePath = value => typeof value === 'string'
  && /^\/assets\/(?:uploads\/)?[a-zA-Z0-9][a-zA-Z0-9_.-]*\.(?:jpe?g|png|webp)$/i.test(value)
  && !value.includes('..');
const generatedPath = value => typeof value === 'string'
  && /^\/assets\/generated\/[a-zA-Z0-9][a-zA-Z0-9_-]*-[a-f0-9]{16}-[1-9]\d{0,3}\.webp$/.test(value);

export function publishedMediaIndex(media) {
  const images = {};
  for (const [source, item] of Object.entries(media)) {
    if (!sourcePath(source) || !generatedPath(item?.src)
      || ![item.width, item.height].every(n => Number.isInteger(n) && n > 0 && n <= 1600)) {
      throw new Error('Index public des images invalide.');
    }
    images[source] = {src:item.src, width:item.width, height:item.height};
  }
  return {schema:1, images};
}

export function createMediaResolver(index) {
  if (index?.schema !== 1 || !index.images || Array.isArray(index.images)
    || Object.keys(index.images).length > 5000) throw new Error('Index public des images invalide.');
  const {images} = publishedMediaIndex(index.images);
  return function resolveAsset(source, getAsset, field) {
    if (!sourcePath(source)) return null;
    let asset = getAsset ? getAsset(source, field) : source;
    // Do not clone AssetProxy: its prototype and fileObj are used by Decap.
    if (asset?.fileObj || asset?.path === 'empty.svg' || String(asset).startsWith('blob:')) return asset;
    const url = asset == null ? '' : String(asset);
    const upload=source.startsWith('/assets/uploads/');
    const name=upload ? source.slice('/assets/uploads/'.length) : '';
    const unresolved=value => !value || value===source || value===`https://www.jlm-chauffage.com${source}`
      || (upload && (value===name || value===`src${source}`));
    const isSource = unresolved(url);
    if (!isSource) return asset;
    if (images[source]) return images[source].src;
    if (!upload) return asset || source;
    // Relative filenames use Decap's authenticated media loader. This also lets
    // an unpublished import regain its blob after an editor reload.
    if (getAsset) {
      asset = getAsset(name, field);
      const resolved = asset == null ? '' : String(asset);
      if (asset?.fileObj || asset?.path === 'empty.svg' || !unresolved(resolved)) return asset;
    }
    return null; // Keep the draft intact and let the editor explain the absence.
  };
}
