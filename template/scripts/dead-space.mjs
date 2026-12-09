/**
 * The dead-space part of the look check (scripts/check-look.mjs): columns side by side where one column's content
 * stops far short of its neighbour's, leaving a large empty area beside it, such as a small photo next to a long
 * column of text. It is a warning for whoever built the site to look at and judge, never a failure: some uneven
 * columns are meant.
 *
 * `deadSpace` runs in the page (check-look sends its source to Chrome), once at each width. A row is two or more
 * children of a flex or grid box that sit side by side, each at least `minWidth` wide. A column's content is its
 * text, pictures, embeds, form fields and background images, not its own box (a grid stretches every column to the
 * row's height). A column is flagged when its content is under `ratio` of the tallest column's and leaves an empty
 * stretch over `empty` pixels. Left out: the header, nav and footer, a column that is or holds something sticky (it
 * travels down beside the tall one), a side heading (a column that is only a heading, with at most a kicker or a short
 * line: it labels the column beside it), a column beside a form (the form sets the row's height, and its intro or the
 * contact details beside it are short by design), and a row whose columns are all short.
 */

/** The starting figures, tuned on the published demos. */
export const DEAD_SPACE = { ratio: 0.5, empty: 400, minWidth: 150 };

/** Runs in the page. Returns each flagged row: its section, both columns' content heights and the empty stretch. */
export function deadSpace({ ratio, empty, minWidth }) {
  const html = document.documentElement;
  const vw = html.clientWidth;
  const clean = (text) => (text ?? '').replace(/\s+/g, ' ').trim();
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
  const styles = new Map();
  const style = (el) => {
    if (!styles.has(el)) styles.set(el, getComputedStyle(el));
    return styles.get(el);
  };
  const main = document.querySelector('main');
  const scope = main ?? document.body;
  const outside = main
    ? 'nav, footer, [role=navigation], [role=contentinfo], dialog'
    : 'header, nav, footer, [role=banner], [role=navigation], [role=contentinfo], dialog';

  /** The band a box's children can paint in: its own box if it clips them, inside whatever clips it. */
  const clips = new Map();
  const clipOf = (el) => {
    if (!el || el === html) return null;
    if (clips.has(el)) return clips.get(el);
    let band = clipOf(el.parentElement);
    const cs = style(el);
    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible' || cs.clipPath !== 'none') {
      const r = el.getBoundingClientRect();
      band = band ? { top: Math.max(band.top, r.top), bottom: Math.min(band.bottom, r.bottom) } : { top: r.top, bottom: r.bottom };
    }
    clips.set(el, band);
    return band;
  };

  /** What a visitor sees in a column, as vertical spans: text lines, pictures, embeds, fields, background images. */
  const REPLACED = new Set(['IMG', 'SVG', 'VIDEO', 'CANVAS', 'IFRAME', 'OBJECT', 'EMBED', 'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON']);
  const spansOf = (col) => {
    const box = col.getBoundingClientRect();
    const spans = [];
    const add = (r, band) => {
      if (r.width < 2) return;
      const top = Math.max(r.top, box.top, band ? band.top : -Infinity);
      const bottom = Math.min(r.bottom, box.bottom, band ? band.bottom : Infinity);
      if (bottom - top >= 2) spans.push([top, bottom]);
    };
    const visit = (el) => {
      const cs = style(el);
      if (cs.display === 'none' || cs.position === 'fixed') return;
      const tag = el.tagName.toUpperCase();
      const seen = cs.visibility === 'visible';
      if (REPLACED.has(tag) || cs.backgroundImage !== 'none') {
        if (seen && !(tag === 'INPUT' && el.type === 'hidden')) add(el.getBoundingClientRect(), clipOf(el.parentElement));
        if (REPLACED.has(tag)) return;
      }
      for (const child of el.childNodes) {
        if (child.nodeType === 1) visit(child);
        else if (child.nodeType === 3 && seen && child.data.trim()) {
          const range = document.createRange();
          range.selectNodeContents(child);
          for (const r of range.getClientRects()) add(r, clipOf(el));
        }
      }
    };
    visit(col);
    spans.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const [top, bottom] of spans) {
      const last = merged[merged.length - 1];
      if (last && top <= last[1]) last[1] = Math.max(last[1], bottom);
      else merged.push([top, bottom]);
    }
    return merged;
  };
  const sticky = (col) => style(col).position === 'sticky' || [...col.querySelectorAll('*')].some((e) => style(e).position === 'sticky');
  const sideHeading = (col) => {
    const headings = [...col.querySelectorAll('h1, h2, h3, h4')];
    if (!headings.length || col.matches('img, video, iframe, canvas') || col.querySelector('img, video, iframe, canvas')) return false;
    return clean(col.innerText).length - headings.reduce((n, h) => n + clean(h.innerText).length, 0) <= 80;
  };
  const what = (col) => {
    const text = clean(col.innerText);
    const media = col.matches('img, video, iframe, canvas') ? col : col.querySelector('img, video, iframe, canvas');
    if (media && text.length < 80) return { IFRAME: 'a map or embed', VIDEO: 'a video' }[media.tagName] ?? 'a photo';
    return text ? `"${text.length > 40 ? `${text.slice(0, 39)}…` : text}"` : 'a graphic';
  };
  /** The section a row is in, as the agent would look for it: its id and its heading. */
  const sectionOf = (el) => {
    const section = el.closest('section, article') ?? el;
    let id = '';
    for (let e = el; e && e !== scope.parentElement; e = e.parentElement) {
      if (e.id && e !== main) {
        id = e.id;
        break;
      }
    }
    let heading = section.querySelector('h1, h2, h3');
    if (!heading) heading = [...scope.querySelectorAll('h1, h2, h3')].filter((h) => h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
    return { id, heading: heading ? clean(heading.textContent).slice(0, 60) : '' };
  };
  /** A box's children as layout sees them: `display: contents` wrappers are looked through. */
  const itemsOf = (el) =>
    [...el.children].flatMap((child) => (style(child).display === 'contents' ? itemsOf(child) : [child]));

  const found = [];
  for (const box of scope.querySelectorAll('*')) {
    if (!/flex|grid/.test(style(box).display) || box.closest(outside)) continue;
    const items = itemsOf(box).filter((e) => {
      const cs = style(e);
      if (cs.display === 'none' || cs.position === 'absolute' || cs.position === 'fixed' || cs.visibility !== 'visible') return false;
      const r = e.getBoundingClientRect();
      return r.width >= minWidth && r.height >= 1 && r.right > 0 && r.left < vw;
    });
    if (items.length < 2) continue;
    // Side by side: apart across the page and sharing most of the shorter one's height. Rows of a grid come apart.
    const rects = items.map((e) => e.getBoundingClientRect());
    const group = items.map((_, i) => i);
    const root = (i) => (group[i] === i ? i : (group[i] = root(group[i])));
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = rects[i];
        const b = rects[j];
        const apart = Math.min(a.right, b.right) - Math.max(a.left, b.left) <= 1;
        const level = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) >= 0.5 * Math.min(a.height, b.height);
        if (apart && level) group[root(i)] = root(j);
      }
    }
    const rows = new Map();
    items.forEach((e, i) => rows.set(root(i), [...(rows.get(root(i)) ?? []), e]));
    for (const row of rows.values()) {
      if (row.length < 2) continue;
      const cols = row
        .map((el) => ({ el, spans: spansOf(el) }))
        .filter((c) => c.spans.length)
        .map((c) => ({ ...c, top: c.spans[0][0], bottom: c.spans[c.spans.length - 1][1] }))
        .map((c) => ({ ...c, height: c.bottom - c.top }));
      if (cols.length < 2) continue;
      const tall = cols.reduce((a, b) => (b.height > a.height ? b : a));
      const form = tall.el.closest('form') ?? tall.el.querySelector('form');
      if (form && form.getBoundingClientRect().height >= 0.5 * tall.height) continue;
      const top = Math.min(...cols.map((c) => c.top));
      const bottom = Math.max(...cols.map((c) => c.bottom));
      let worst = null;
      for (const col of cols) {
        if (col === tall || col.height >= ratio * tall.height) continue;
        // The longest stretch of the row with nothing in this column: above its content, inside it, or below it.
        let gap = { size: col.top - top, where: 'above' };
        col.spans.forEach((span, i) => {
          const next = col.spans[i + 1];
          const size = (next ? next[0] : bottom) - span[1];
          if (size > gap.size) gap = { size, where: next ? 'between' : 'below' };
        });
        if (gap.size <= empty || (worst && gap.size <= worst.gap.size) || sticky(col.el) || sideHeading(col.el)) continue;
        worst = { col, gap };
      }
      if (!worst) continue;
      found.push({
        width: vw,
        section: sectionOf(box),
        selector: path(box),
        short: { height: Math.round(worst.col.height), what: what(worst.col.el), selector: path(worst.col.el) },
        tall: { height: Math.round(tall.height), what: what(tall.el) },
        empty: Math.round(worst.gap.size),
        where: worst.gap.where,
      });
    }
  }
  return found;
}
