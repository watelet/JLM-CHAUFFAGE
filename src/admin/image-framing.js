/** Shared by the static renderer, editor preview and image controls. No DOM needed. */
const finite = value => typeof value === 'number' && Number.isFinite(value);
const bounded = (value, fallback, min, max) => finite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const legacyPositions = Object.freeze({
  top: [50, 0], 'center top': [50, 0], bottom: [50, 100], 'center bottom': [50, 100],
  left: [0, 50], 'left center': [0, 50], right: [100, 50], 'right center': [100, 50],
  center: [50, 50], 'center center': [50, 50],
});
const settings = value => typeof value === 'string' ? { context: value } : value || {};

export function normalizeFraming(image = {}, options = {}) {
  image = image && typeof image === 'object' ? image : {};
  const { context, viewportWidth = 1440, cardIndex } = settings(options);
  let [x, y] = typeof image.position === 'string' && own(legacyPositions, image.position) ? legacyPositions[image.position] : [50, 50];
  const percentage = typeof image.position === 'string' && /^center (\d{1,3}(?:\.\d+)?)%$/.exec(image.position);
  if (percentage) y = bounded(Number(percentage[1]), 50, 0, 100);
  if (!image.position) {
    if (context === 'homehero') y = viewportWidth <= 800 ? 43 : 46;
    if (context === 'homecard' && cardIndex === 0) y = 40;
    if (context === 'homecard' && cardIndex === 2) y = 35;
  }
  const framing = image.framing;
  const explicit = Boolean(framing && typeof framing === 'object' && !Array.isArray(framing)
    && ['x', 'y', 'zoom'].some(key => own(framing, key)));
  if (explicit) {
    x = bounded(framing.x, x, 0, 100);
    y = bounded(framing.y, y, 0, 100);
  }
  const fit = image.fit === 'contain' || image.fit === undefined && ['logo', 'footer-logo'].includes(context) ? 'contain' : 'cover';
  const zoom = fit === 'contain' ? 1 : bounded(explicit ? framing.zoom : undefined, 1, 1, 3);
  return { fit, x, y, zoom, explicit };
}

export function framingStyle(image, options) {
  const { fit, x, y, zoom } = normalizeFraming(image, options);
  const position = `${x}% ${y}%`;
  return { objectFit: fit, objectPosition: position, transform: zoom === 1 ? 'none' : `scale(${zoom})`, transformOrigin: position };
}

/** Image area in the actual page layout, used to scale small editor thumbnails. */
export function imageFrameGeometry(context, { viewportWidth = 1440, frameWidth, image = {}, columns = 2 } = {}) {
  image = image && typeof image === 'object' ? image : {};
  const viewport = finite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1440;
  const mobile = viewport <= 800;
  const container = Math.max(1, mobile ? viewport - 40 : viewport <= 1100 ? viewport - 64 : Math.min(1200, viewport - 96));
  const naturalRatio = finite(image.width) && image.width > 0 && finite(image.height) && image.height > 0 ? image.width / image.height : 1;
  let width = container, height;
  if (context === 'homehero') {
    width = mobile ? container : (container - (viewport >= 1600 ? 100 : viewport > 1100 ? 66 : 35)) / 2.12 - 14;
    height = mobile ? 300 : viewport <= 1100 ? 420 : 430;
  } else if (context === 'homecard') {
    width = mobile ? container : (container - 2 * (viewport <= 1100 ? 22 : 30)) / 3;
    height = mobile ? 214 : 224;
  } else if (context === 'pro') {
    width = mobile ? container : (container - (viewport <= 1100 ? 48 : 80)) * 0.9 / 1.9;
    height = mobile ? 235 : 330;
  } else if (context === 'hero' || context === 'hero-legacy') {
    width = mobile ? container : (container - 70) / 2.2;
    if (context === 'hero-legacy') height = mobile ? 270 : 420;
  } else if (context === 'logo' || context === 'footer-logo') {
    width = context === 'footer-logo' ? mobile ? 175 : 200 : mobile ? 157 : viewport <= 1100 ? 180 : 208;
  } else {
    const count = mobile ? 1 : Math.max(1, Math.min(3, Math.round(finite(columns) ? columns : 2)));
    const available = mobile || context === 'homegallery' ? container : Math.max(1, container - 380);
    width = (available - 24 * (count - 1)) / count;
  }
  if (finite(frameWidth) && frameWidth > 0) width = frameWidth;
  width = Math.max(1, width);
  if (height === undefined) {
    const ratio = context === 'hero' ? 4 / 3 : ['logo', 'footer-logo'].includes(context) || image.fit === 'contain' ? naturalRatio : 8 / 5;
    height = width / ratio;
  }
  return { width, height, ratio: width / height };
}
