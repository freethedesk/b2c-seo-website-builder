import type { Focus } from '@/lib/photo-shape';

/**
 * The related-pages block a site's content pages end on. It interlinks the site: four of the business's own
 * pages, the main money pages pinned on every page but their own, the most relevant others filling the rest. A
 * related block helps only when its links are on topic and its heading says what they are, so the heading is
 * made from the linked pages' own topics.
 *
 * Every card is a page's own title, one line of its own copy and its own photo: the block makes no claim of its own.
 */

export interface RelatedPage {
  /** The page's path in the site, as its content writes it (`/services/hot-water/`). */
  path: string;
  /** The page's own title or heading. */
  title: string;
  /** One line of the page's own copy: its summary, or the first sentence of its lead. */
  line: string;
  /** The page's own photo, ready to draw (the site resolves it), and the part its frame keeps; none, and the card has no picture. */
  image?: { src: string; alt: string; focus?: Focus };
  /** What the page is, for the block's heading: "hot water systems". */
  topic: string;
}

export interface RelatedPlan {
  /** Every page a block may link to. */
  pages: RelatedPage[];
  /** The business's main money pages (one or two), on every page's block but their own. */
  pinned: string[];
  /** The rest, most relevant first, for a page with no list of its own. */
  fill: string[];
  /** A page's own fill order, most relevant first, where it differs from `fill`. */
  by?: Record<string, string[]>;
  /** Cards in a block: 3 or 4 (default 4). */
  count?: 3 | 4;
  /** The small label over the heading (default "Related pages"). */
  kicker?: string;
}

export interface RelatedBlock {
  kicker: string;
  title: string;
  pages: RelatedPage[];
}

/** "a, b and c", the first letter capitalised. */
function list(topics: string[]): string {
  const text = topics.length > 1 ? `${topics.slice(0, -1).join(', ')} and ${topics.at(-1)}` : (topics[0] ?? '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The block for the page at `path`: never a link to itself, its slot going to the next most relevant page. */
export function relatedFor(plan: RelatedPlan, path: string): RelatedBlock {
  const byPath = new Map(plan.pages.map((p) => [p.path, p]));
  const order = [...plan.pinned, ...(plan.by?.[path] ?? []), ...plan.fill];
  for (const p of order) if (!byPath.has(p)) throw new Error(`related: no page ${p} in the plan's pages`);
  for (const p of plan.pages) if (!p.topic) throw new Error(`related: ${p.path} has no topic`);
  const chosen = [...new Set(order)].filter((p) => p !== path).slice(0, plan.count ?? 4).map((p) => byPath.get(p)!);
  return { kicker: plan.kicker ?? 'Related pages', title: list(chosen.map((p) => p.topic)), pages: chosen };
}

/** One line from a page's copy: its first sentence. */
export function firstSentence(text: string): string {
  const match = text.match(/^.+?[.!?](?=\s+[A-Z"'‘“(]|$)/s);
  return (match ? match[0] : text).trim();
}
