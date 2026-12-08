import { useSyncExternalStore } from 'react';

import { siteHref } from '@/lib/paths';

/**
 * A shop's cart and wish list, kept in the visitor's own browser: nothing is sent anywhere. Each list is stored under
 * the site's own folder, so two sites served from one address keep separate carts. Going live, the cart hands its
 * lines to the shop's own checkout; until then the checkout says nothing was ordered (ShopLists.tsx).
 */

/** One product, as a list shows it. `key` tells two lines apart: the product's address, and its choice if it has one. */
export interface ListItem {
  key: string;
  name: string;
  /** The product's page, as a path of this site. */
  href: string;
  /** As the shop prints it: "$1,299.00". */
  price?: string;
  /** The choice made ("Black"), where the product has choices. */
  choice?: string;
  image?: { src: string; alt: string };
}

export interface CartLine extends ListItem {
  quantity: number;
}

export const MOST = 99;
const CHANGED = 'site-shop-lists';
const EMPTY: never[] = [];
const cache = new Map<string, { raw: string | null; items: unknown[] }>();

const storageKey = (list: string) => `${list}:${siteHref('', '/')}`;

function snapshot<T>(list: string): T[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(storageKey(list));
  } catch {
    // A browser that keeps nothing (storage off): the list is empty, and adding to it is said to fail.
  }
  const hit = cache.get(list);
  if (hit && hit.raw === raw) return hit.items as T[];
  let items: unknown[] = [];
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) items = parsed.filter((item) => item && typeof item.key === 'string' && typeof item.name === 'string');
  } catch {
    items = [];
  }
  cache.set(list, { raw, items });
  return items as T[];
}

function subscribe(changed: () => void) {
  window.addEventListener('storage', changed);
  window.addEventListener(CHANGED, changed);
  return () => {
    window.removeEventListener('storage', changed);
    window.removeEventListener(CHANGED, changed);
  };
}

/** Saves a list; false where the browser keeps nothing. */
function write(list: string, items: unknown[]): boolean {
  try {
    window.localStorage.setItem(storageKey(list), JSON.stringify(items));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(CHANGED));
  return true;
}

const clamp = (quantity: number) => Math.min(MOST, Math.max(1, Math.round(quantity) || 1));

export const cart = {
  /** Adds the product, or more of it where it is already in the cart. */
  add(item: ListItem, quantity: number): boolean {
    const lines = snapshot<CartLine>('cart');
    const there = lines.find((line) => line.key === item.key);
    const next = there
      ? lines.map((line) => (line === there ? { ...line, quantity: clamp(line.quantity + quantity) } : line))
      : [...lines, { ...item, quantity: clamp(quantity) }];
    return write('cart', next);
  },
  setQuantity(key: string, quantity: number) {
    write('cart', snapshot<CartLine>('cart').map((line) => (line.key === key ? { ...line, quantity: clamp(quantity) } : line)));
  },
  remove(key: string) {
    write('cart', snapshot<CartLine>('cart').filter((line) => line.key !== key));
  },
};

export const wishList = {
  /** Saves the product, or takes it off where it is saved already. */
  toggle(item: ListItem): boolean {
    const items = snapshot<ListItem>('wish-list');
    return write('wish-list', items.some((i) => i.key === item.key) ? items.filter((i) => i.key !== item.key) : [...items, item]);
  },
  remove(key: string) {
    write('wish-list', snapshot<ListItem>('wish-list').filter((i) => i.key !== key));
  },
};

/** The cart's lines; empty on the server and until the page has loaded in the browser. */
export const useCart = () => useSyncExternalStore(subscribe, () => snapshot<CartLine>('cart'), () => EMPTY as CartLine[]);
export const useWishList = () => useSyncExternalStore(subscribe, () => snapshot<ListItem>('wish-list'), () => EMPTY as ListItem[]);
/** False on the server and in the first draw in the browser; true once the page can use the lists. */
export const useLoaded = () => useSyncExternalStore(() => () => {}, () => true, () => false);

/** A price as a number: "$1,299.00" is 1299. Null for none. */
export function amountOf(price?: string): number | null {
  if (!price) return null;
  const amount = Number(price.replace(/[^0-9.]/g, ''));
  return Number.isFinite(amount) ? amount : null;
}

/** An amount in the shop's own style, its currency sign taken from one of its prices ("$" by default). */
export function priceOf(amount: number, like?: string): string {
  const sign = like?.match(/^[^\d]*/)?.[0] ?? '$';
  return `${sign}${amount.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
