'use client';

import { Check, ChevronDown, Weight, type LucideIcon } from 'lucide-react';
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';

import { BUTTON } from '@/components/site/buttons';
import type { Reach } from '@/components/site/ShopLists';
import { focusFieldClassName, focusRingClassName } from '@/lib/controlState';
import { countriesFrom, fillIn, isEmail, phoneDigits, type Label, type LabelIcon, type LabelTone } from '@/lib/shop-addons';
import { useLoaded } from '@/lib/shop-lists';
import { cn } from '@/lib/utils';

/**
 * A shop's add-ons, as the original's apps work, in their words: the stock alert an out-of-stock product offers, the
 * labels on a product's picture and under its title, and the cart's shipping calculator. Each would send something
 * (an alert to sign up, a postcode to quote), so until the site goes live each checks what is typed as a live form
 * would, then says nothing was sent and offers the phone, as the account forms do (ShopLists.tsx). Their fields have
 * no names, so nothing is carried even before the page has loaded. What they decide is in lib/shop-addons.ts.
 */

const TEXT_LINK = 'font-strong text-text-action underline-offset-4 hover:underline';
const FIELD = `block min-h-[var(--tap-min)] w-full rounded-md border border-border-strong bg-surface-page px-m py-s text-body text-text-primary ${focusFieldClassName}`;
const LABEL = 'text-body-sm font-strong text-text-primary';

/** The line that says nothing was sent, with the phone. */
function NotSent({ said, ask, reach }: { said: string; ask: string; reach: Reach }) {
  return (
    <p role="status" className="m-0 rounded-md border border-border-default bg-surface-page px-m py-s text-body-sm text-text-primary">
      {said} {ask}, call {reach.name} on{' '}
      <a href={reach.phoneHref} className={cn('whitespace-nowrap', TEXT_LINK)}>
        {reach.phone}
      </a>
      .
    </p>
  );
}

/* ------------------------------------------------------------------------------------------------ stock alert */

/** The alert's words, as the original's app has them. */
export interface StockAlertWords {
  title: string;
  /** Its paragraphs, a blank line between each. */
  text: string;
  /** The two ways to be told: the buttons' words ("Email", "SMS"). Without `sms`, email alone. */
  email: string;
  sms?: string;
  emailPlaceholder: string;
  phonePlaceholder?: string;
  button: string;
  /** The line under the button. */
  privacy?: string;
  /** Nothing typed. */
  empty: string;
  invalidEmail: string;
  invalidPhone?: string;
}

/**
 * The box an out-of-stock product (or an out-of-stock choice of one) offers: be told when it is back, by email or by
 * text message. Email and SMS switch the field; SMS has the countries' calling codes, the shop's own (`country`)
 * first. It checks what is typed as the original does, in its words, then sends nothing: a line says so and offers
 * the phone. `choice` names the choice it is for.
 */
export function StockAlert({
  words,
  product,
  choice,
  country = 'AU',
  reach,
  heading: Heading = 'h2',
}: {
  words: StockAlertWords;
  product: string;
  choice?: string;
  country?: string;
  reach: Reach;
  heading?: 'h2' | 'h3';
}) {
  const loaded = useLoaded();
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [by, setBy] = useState<'email' | 'sms'>('email');
  const [code, setCode] = useState(country);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const countries = countriesFrom(country);
  const dial = countries.find((c) => c.code === code) ?? countries[0];

  const switchTo = (to: 'email' | 'sms') => (setBy(to), setError(null), setSent(false));
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = field.current?.value.trim() ?? '';
    const wrong = !value ? words.empty : by === 'email' ? (isEmail(value) ? null : words.invalidEmail) : phoneDigits(value, dial.dial) ? null : (words.invalidPhone ?? words.empty);
    setError(wrong);
    setSent(!wrong);
    if (wrong) field.current?.focus();
  };
  const toggle = (on: boolean) =>
    cn('min-h-[var(--tap-min)] px-s text-body font-strong', on ? 'bg-action-primary text-text-on-brand' : 'bg-surface-page text-text-primary hover:text-text-action', focusRingClassName);
  const described = error ? `${id}-error` : undefined;

  return (
    <form onSubmit={submit} noValidate aria-labelledby={`${id}-title`} className="grid gap-s rounded-lg border border-border-default bg-surface-muted p-m">
      <Heading id={`${id}-title`} className="m-0 text-lead leading-snug font-heavy text-text-primary">
        {words.title}
      </Heading>
      {words.text.split(/\n\s*\n/).map((p) => (
        <p key={p} className="m-0 text-body-sm text-text-secondary">
          {p.trim()}
        </p>
      ))}
      {words.sms && (
        <div role="group" aria-labelledby={`${id}-title`} className="grid grid-cols-2 overflow-hidden rounded-md border border-border-strong">
          <button type="button" aria-pressed={by === 'email'} onClick={() => switchTo('email')} className={toggle(by === 'email')}>
            {words.email}
          </button>
          <button type="button" aria-pressed={by === 'sms'} onClick={() => switchTo('sms')} className={cn(toggle(by === 'sms'), 'border-l border-border-strong')}>
            {words.sms}
          </button>
        </div>
      )}
      {/* No names: a field without one is never sent, even by a submit before the page has loaded. */}
      {by === 'email' ? (
        <div>
          <label htmlFor={`${id}-field`} className="sr-only">
            {words.emailPlaceholder}
          </label>
          <input
            key="email"
            ref={field}
            id={`${id}-field`}
            type="email"
            autoComplete="email"
            spellCheck={false}
            placeholder={words.emailPlaceholder}
            aria-invalid={Boolean(error)}
            aria-describedby={described}
            onInput={() => setSent(false)}
            className={FIELD}
          />
        </div>
      ) : (
        <div className="flex gap-xs">
          {/* The calling code: the select itself is see-through over its code, so the box stays narrow. */}
          <div className="relative flex min-h-[var(--tap-min)] shrink-0 items-center gap-2xs rounded-md border border-border-strong bg-surface-page px-s text-body text-text-primary focus-within:border-border-focus focus-within:shadow-focus">
            <span aria-hidden="true">
              {dial.code} +{dial.dial}
            </span>
            <ChevronDown className="size-4 text-text-muted" aria-hidden="true" />
            <label htmlFor={`${id}-code`} className="sr-only">
              Country
            </label>
            <select id={`${id}-code`} value={code} onChange={(e) => setCode(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0">
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} +{c.dial}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0 flex-1">
            <label htmlFor={`${id}-field`} className="sr-only">
              Mobile number
            </label>
            <input
              key="sms"
              ref={field}
              id={`${id}-field`}
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder={words.phonePlaceholder}
              aria-invalid={Boolean(error)}
              aria-describedby={described}
              onInput={() => setSent(false)}
              className={FIELD}
            />
          </div>
        </div>
      )}
      {error && (
        <p id={`${id}-error`} className="m-0 text-body-sm font-strong text-text-danger">
          {error}
        </p>
      )}
      <button type="submit" disabled={!loaded} className={cn(BUTTON.primary, 'w-full disabled:cursor-not-allowed disabled:opacity-60')}>
        {words.button}
      </button>
      {sent && (
        <NotSent said="This form can’t send alerts yet, so nothing was sent." ask={`To ask when ${product}${choice ? ` (${choice})` : ''} is back in stock`} reach={reach} />
      )}
      {words.privacy && <p className="m-0 text-body-sm text-text-muted">{words.privacy}</p>}
    </form>
  );
}

/* ------------------------------------------------------------------------------------------------ labels */

/** Each look as a ground and its text, every pair at 4.5:1 or more. */
const TONE: Record<LabelTone, string> = {
  success: 'bg-text-success text-text-on-dark',
  warning: 'bg-fill-warning text-text-primary',
  danger: 'bg-text-danger text-text-on-dark',
  info: 'bg-text-info text-text-on-dark',
  dark: 'bg-surface-dark text-text-on-dark',
  brand: 'bg-action-primary text-text-on-brand',
};
const ICON: Record<LabelIcon, LucideIcon> = { check: Check, weight: Weight };

function Sticker({ label, size }: { label: Label; size: 'main' | 'card' }) {
  const Mark = label.icon ? ICON[label.icon] : null;
  if (size === 'card') {
    return (
      <li className={cn('inline-flex max-w-full items-center gap-3xs rounded-md px-xs py-4xs text-caption leading-tight font-heavy shadow-s', TONE[label.tone])}>
        {Mark && <Mark className="size-3 shrink-0" strokeWidth={3} aria-hidden="true" />}
        {label.text}
      </li>
    );
  }
  // Round, as the original's stickers are; a long label a rounded block in smaller type, so no word is cut.
  const long = label.text.length > 12;
  return (
    <li
      className={cn(
        'grid place-content-center justify-items-center gap-4xs text-center font-black shadow-s',
        long ? 'max-w-32 rounded-lg px-xs py-2xs text-caption leading-tight' : 'size-16 rounded-full p-2xs text-body-sm leading-none sm:size-20 sm:text-body',
        TONE[label.tone],
      )}
    >
      {Mark && <Mark className="size-4 sm:size-5" strokeWidth={3} aria-hidden="true" />}
      {label.text}
    </li>
  );
}

/**
 * A product's stickers over its picture, in the corners the original puts them: `main` over the product page's large
 * picture, `card` over a card's. Place it inside the picture's box (which must be `relative`), after the picture and
 * outside its link: it lets clicks through. `clear` leaves the top-right corner to a card's heart: the right-hand
 * stickers start under it.
 */
export function PictureLabels({ labels, size, clear = false }: { labels: Label[]; size: 'main' | 'card'; clear?: boolean }) {
  if (!labels.length) return null;
  const left = labels.filter((l) => l.corner === 'top-left');
  const right = labels.filter((l) => l.corner !== 'top-left');
  const stack = cn('pointer-events-none absolute m-0 grid list-none gap-3xs p-0', size === 'card' ? 'max-w-[45%]' : 'gap-xs');
  const inset = size === 'card' ? 'top-xs' : 'top-s';
  return (
    <>
      {left.length > 0 && (
        <ul className={cn(stack, inset, size === 'card' ? 'left-xs' : 'left-s', 'justify-items-start')}>
          {left.map((l) => (
            <Sticker key={l.text} label={l} size={size} />
          ))}
        </ul>
      )}
      {right.length > 0 && (
        <ul className={cn(stack, clear ? 'top-[calc(var(--tap-min)_+_var(--space-xs)_*_2)]' : inset, size === 'card' ? 'right-xs' : 'right-s', 'justify-items-end')}>
          {right.map((l) => (
            <Sticker key={l.text} label={l} size={size} />
          ))}
        </ul>
      )}
    </>
  );
}

/** A product page's badges, under its title, each with the line the original showed on hover. */
export function LabelBadges({ labels }: { labels: Label[] }) {
  if (!labels.length) return null;
  return (
    <ul className="m-0 flex list-none flex-wrap items-center gap-xs p-0">
      {labels.map((l) => {
        const Mark = l.icon ? ICON[l.icon] : null;
        return (
          <li key={l.text} className="flex flex-wrap items-center gap-x-xs gap-y-3xs">
            <span className={cn('inline-flex items-center gap-2xs rounded-pill px-s py-3xs text-label font-heavy tracking-label-eyebrow uppercase', TONE[l.tone])}>
              {Mark && <Mark className="size-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />}
              {l.text}
            </span>
            {l.hint && <span className="text-body-sm text-text-secondary">{l.hint}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------------------------------------ shipping */

/** The calculator's words, as the original's app has them. `title` holds `{location}`. */
export interface ShippingWords {
  title: string;
  postcode: string;
  button: string;
  /** The line under it. */
  note?: string;
  /** The other fields' labels. Default "Country" and "State". */
  country?: string;
  state?: string;
}

/** A country the shop ships to: its states, the one chosen first, and its postcode's pattern (`\d{4}`). */
export interface ShippingCountry {
  name: string;
  code: string;
  states?: string[];
  state?: string;
  postcode?: string;
}

/** A postcode pattern of digits alone (`\d{4}`): the phone shows its keyboard of numbers. */
const DIGITS = /^(\\d|\{\d+(,\d*)?\})+$/;

function Field({ label, children }: { label: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="grid content-start gap-2xs">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {children(id)}
    </div>
  );
}

/**
 * The cart's shipping calculator: the country, its state and the postcode, then the button. The rates come from the
 * shop, so the button says none can be worked out here yet and offers the phone; the title names the place asked
 * about. It checks what is typed as a live form would (a state, a postcode of the country's pattern).
 */
export function ShippingCalculator({ words, countries, reach }: { words: ShippingWords; countries: ShippingCountry[]; reach: Reach }) {
  const loaded = useLoaded();
  const [code, setCode] = useState(countries[0]?.code ?? '');
  const country = countries.find((c) => c.code === code) ?? countries[0];
  const [state, setState] = useState(country?.state ?? country?.states?.[0] ?? '');
  const [postcode, setPostcode] = useState('');
  const [asked, setAsked] = useState<string | null>(null);
  if (!country) return null;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAsked([postcode.trim(), state, country.name].filter(Boolean).join(', '));
  };
  const choose = (next: string) => {
    const to = countries.find((c) => c.code === next);
    setCode(next);
    setState(to?.state ?? to?.states?.[0] ?? '');
    setAsked(null);
  };

  return (
    <form onSubmit={submit} className="grid gap-m rounded-lg border border-border-default bg-surface-page p-m shadow-s sm:p-l">
      <h2 className="m-0 border-b border-border-default pb-s text-title-sm leading-tight font-heavy text-text-primary">{fillIn(words.title, { location: asked ?? country.name })}</h2>
      {/* No names: nothing here is sent, even by a submit before the page has loaded. */}
      <div className="grid gap-s sm:grid-cols-3">
        <Field label={words.country ?? 'Country'}>
          {(id) => (
            <select id={id} value={code} onChange={(e) => choose(e.target.value)} autoComplete="country" required className={FIELD}>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        {country.states && (
          <Field label={words.state ?? 'State'}>
            {(id) => (
              <select id={id} value={state} onChange={(e) => (setState(e.target.value), setAsked(null))} autoComplete="address-level1" required className={FIELD}>
                {country.states!.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        <Field label={words.postcode}>
          {(id) => (
            <input
              id={id}
              type="text"
              inputMode={country.postcode && DIGITS.test(country.postcode) ? 'numeric' : undefined}
              autoComplete="postal-code"
              required
              pattern={country.postcode}
              value={postcode}
              onChange={(e) => (setPostcode(e.target.value), setAsked(null))}
              className={FIELD}
            />
          )}
        </Field>
      </div>
      <button type="submit" disabled={!loaded} className={cn(BUTTON.secondary, 'w-full disabled:cursor-not-allowed disabled:opacity-60 sm:w-fit')}>
        {words.button}
      </button>
      {asked && <NotSent said="Shipping rates can’t be worked out here yet, so none is shown." ask={`For the rate to ${asked}`} reach={reach} />}
      {words.note && <p className="m-0 border-t border-border-default pt-s text-body-sm font-strong text-text-secondary">{words.note}</p>}
    </form>
  );
}
