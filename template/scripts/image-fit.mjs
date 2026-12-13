/**
 * The look check's served pictures: one of the site's own drawn far smaller than its file (more than `most` of the
 * file's pixels to each CSS pixel, at least `slack` px of width to spare: a 2400px photo on a 400px card), or not WebP.
 * Two pixels to a CSS pixel is what a sharp phone screen needs; `most` leaves room for the step to the next size a
 * srcset offers. Icons and SVGs are left out.
 */

export const IMAGE_FIT = { most: 3, slack: 300 };

/** The file's pixels to one CSS pixel where it is drawn, by its object-fit: `cover` fills the box, so the tighter side counts. */
export function pixelsPerPoint({ naturalWidth, naturalHeight, boxWidth, boxHeight, fit }) {
  const across = naturalWidth / boxWidth;
  const down = naturalHeight / boxHeight;
  if (fit === 'cover') return Math.min(across, down);
  if (fit === 'contain' || fit === 'scale-down') return Math.max(across, down);
  if (fit === 'none') return 1;
  return across;
}

/** Too large: more than `most` pixels to a CSS pixel, and more than `slack` px wider than that allows. */
export function tooLarge(image, { most, slack } = IMAGE_FIT) {
  const ppp = pixelsPerPoint(image);
  return ppp > most && image.naturalWidth * (1 - most / ppp) > slack;
}

/** Runs in the page (check-look sends its source to Chrome), with `tooLarge` and `pixelsPerPoint` passed in. */
export function drawnImages(limits, tooLargeFn, pixelsPerPointFn) {
  const found = [];
  const path = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.body && parts.length < 4; e = e.parentElement) {
      const classes = [...e.classList].filter((c) => /^[a-z][\w-]*$/i.test(c)).slice(0, 2);
      parts.unshift(e.tagName.toLowerCase() + (classes.length ? `.${classes.join('.')}` : ''));
    }
    return parts.join(' > ');
  };
  for (const img of document.images) {
    const src = img.currentSrc || img.src;
    if (!src || !img.complete || !img.naturalWidth) continue;
    let url;
    try {
      url = new URL(src, location.href);
    } catch {
      continue;
    }
    if (url.origin !== location.origin || !/\.(jpe?g|png|gif|webp|avif|tiff?|bmp)$/i.test(url.pathname)) continue;
    const box = img.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) continue;
    const image = {
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      boxWidth: box.width,
      boxHeight: box.height,
      fit: getComputedStyle(img).objectFit,
    };
    const webp = /\.webp$/i.test(url.pathname);
    const large = tooLargeFn(image, limits);
    if (!webp || large) {
      found.push({
        src: url.pathname,
        selector: path(img),
        natural: `${img.naturalWidth}x${img.naturalHeight}`,
        drawn: `${Math.round(box.width)}x${Math.round(box.height)}`,
        ratio: Math.round(pixelsPerPointFn(image) * 10) / 10,
        webp,
        large,
      });
    }
  }
  return found;
}
