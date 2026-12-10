/**
 * The tap-target part of the look check (scripts/check-look.mjs), on the phone: a link, button or form field under
 * 48x48px that sits so close to another that a fingertip (a 48px square) centred on it covers at least a quarter as
 * much of the other as of itself. The rule is Lighthouse's tap-targets audit. Left out, as there: links inside running
 * text (WCAG exempts them too), a target inside another, two links to the same page, and what a visitor cannot see or
 * reach (hidden, clipped, off the screen's sides, 1px screen-reader text). A fixed or sticky bar is compared only with
 * what is in it: where it sits over the rest depends on the scroll.
 *
 * `tapTargets` runs in the page, scrolled to the top (check-look sends its source to Chrome).
 */

/** Lighthouse's figures: the fingertip's size and how much of it another target may take. */
export const TAP_TARGETS = { size: 48, overlap: 0.25 };

/** Runs in the page. Returns each target too close to another: both named, its size, and the overlap. */
export function tapTargets({ size, overlap }) {
  const html = document.documentElement;
  const vw = html.clientWidth;
  const SELECTOR = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], ' +
    '[role=checkbox], [role=radio], [role=switch], [role=tab], [role=menuitem], [role=option]';
  const clean = (text) => (text ?? '').replace(/\s+/g, ' ').trim();
  const label = (el) => {
    const text = clean(el.innerText) || clean(el.getAttribute('aria-label')) || clean(el.labels?.[0]?.innerText)
      || clean(el.querySelector('img[alt]')?.getAttribute('alt')) || clean(el.getAttribute('placeholder')) || el.tagName.toLowerCase();
    return text.length > 40 ? `${text.slice(0, 39)}…` : text;
  };
  const path = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.body && e !== html && parts.length < 4; e = e.parentElement) {
      let part = e.tagName.toLowerCase();
      if (e.id) {
        parts.unshift(`${part}#${CSS.escape(e.id)}`);
        break;
      }
      const classes = [...e.classList].filter((c) => /^[a-z][\w-]*$/i.test(c)).slice(0, 2);
      if (classes.length) part += `.${classes.join('.')}`;
      parts.unshift(part);
    }
    return parts.join(' > ');
  };
  const hidden = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse' || Number(cs.opacity) === 0) return true;
      if (e.hasAttribute('inert') || e.getAttribute('aria-hidden') === 'true') return true;
      if (e.tagName === 'DETAILS' && !e.open && e !== el && !el.closest('summary')) return true;
      if (e.tagName === 'DIALOG' && !e.open) return true;
    }
    return false;
  };
  /** The outermost fixed or sticky box around it, or null: targets are compared only within one. */
  const layerOf = (el) => {
    let layer = null;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) layer = e;
    return layer;
  };
  /** A link in a sentence: inline, beside the sentence's own text (Lighthouse's test). */
  const inText = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      if (!/^inline(-block)?$/.test(getComputedStyle(e).display)) return false;
      const parent = e.parentElement;
      if (parent && (parent.textContent ?? '').length - (e.textContent ?? '').length >= 5
        && [...parent.childNodes].some((node) => node !== e && node.nodeType === Node.TEXT_NODE && node.textContent.trim())) return true;
    }
    return false;
  };
  const box = ({ left, top, right, bottom }) => ({ left, top, right, bottom, width: right - left, height: bottom - top });
  const meet = (a, b) =>
    box({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
  const join = (a, b) =>
    box({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) });
  const area = (a, b) => {
    const m = meet(a, b);
    return m.width > 0 && m.height > 0 ? m.width * m.height : 0;
  };
  const contains = (a, b) => b.left >= a.left && b.right <= a.right && b.top >= a.top && b.bottom <= a.bottom;
  const touch = (a, b) => a.left <= b.right && b.left <= a.right && a.top <= b.bottom && b.top <= a.bottom;
  /** A rect cut to what its clipping ancestors and the screen's sides let show. */
  const shown = (el, rect) => {
    let r = meet(rect, { left: 0, right: vw, top: -Infinity, bottom: Infinity });
    for (let e = el.parentElement; e && e !== document.body && e !== html && r.width > 1 && r.height > 1; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible' || /paint|strict|content/.test(cs.contain)) r = meet(r, e.getBoundingClientRect());
    }
    return r;
  };
  /** Where a finger can land: its own boxes and its children's, seen, minus slivers and boxes inside others, joined
   * where they line up into one area (a link's icon beside its words). */
  const rectsOf = (el) => {
    let rects = [el, ...el.querySelectorAll('*')].filter((e) => e === el || !hidden(e))
      .flatMap((e) => [...e.getClientRects()].map((r) => shown(e, box(r))))
      .filter((r) => r.width > 1 && r.height > 1);
    rects = rects.filter((r, i) => !rects.some((o, j) => j !== i && contains(o, r) && (!contains(r, o) || j < i)));
    for (let merged = true; merged; ) {
      merged = false;
      for (let i = 0; i < rects.length && !merged; i += 1) {
        for (let j = i + 1; j < rects.length && !merged; j += 1) {
          const [a, b] = [rects[i], rects[j]];
          const near = (x, y) => Math.abs(x - y) <= 10;
          const lineUp = near(a.top, b.top) || near(a.bottom, b.bottom) || near(a.left, b.left) || near(a.right, b.right);
          if (!touch(a, b) || !lineUp) continue;
          const joined = join(a, b);
          const mid = { left: joined.left + joined.width / 2, top: joined.top + joined.height / 2 };
          if (![a, b].some((r) => contains(r, { ...mid, right: mid.left, bottom: mid.top }))) continue;
          rects = [...rects.filter((r) => r !== a && r !== b), joined];
          merged = true;
        }
      }
    }
    return rects;
  };

  const all = [...document.body.querySelectorAll(SELECTOR)];
  const targets = all
    .filter((el) => !el.parentElement?.closest(SELECTOR) && !hidden(el) && !inText(el))
    .map((el) => ({ el, rects: rectsOf(el), href: typeof el.href === 'string' ? el.href : '', layer: layerOf(el) }))
    .filter((t) => t.rects.length);

  const found = new Map();
  for (const [i, t] of targets.entries()) {
    if (!t.rects.every((r) => r.width < size || r.height < size)) continue;
    for (const [j, o] of targets.entries()) {
      if (i === j || o.layer !== t.layer || found.has(`${j}|${i}`)) continue;
      if (t.href && t.href === o.href && /^https?:/.test(t.href)) continue;
      if (t.rects.every((a) => o.rects.every((b) => contains(a, b) || contains(b, a)))) continue;
      let worst = 0;
      for (const r of t.rects) {
        const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
        const finger = box({ left: x - size / 2, top: y - size / 2, right: x + size / 2, bottom: y + size / 2 });
        const mine = area(finger, r);
        for (const s of o.rects) worst = Math.max(worst, mine ? area(finger, s) / mine : 0);
      }
      if (worst < overlap) continue;
      const big = t.rects.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a));
      found.set(`${i}|${j}`, {
        selector: path(t.el), text: label(t.el), width: Math.round(big.width), height: Math.round(big.height),
        near: { selector: path(o.el), text: label(o.el) }, overlap: Math.round(worst * 100) / 100,
      });
    }
  }
  return [...found.values()];
}
