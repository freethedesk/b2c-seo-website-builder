'use client';

import { Heart, Mail, Minus, Plus, ShoppingCart } from 'lucide-react';
import Link from '@/components/common/Link';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';

import { BUTTON } from '@/components/site/buttons';
import { Icon } from '@/components/site/icons';
import { ShippingCalculator, StockAlert, type ShippingCountry, type ShippingWords, type StockAlertWords } from '@/components/site/ShopAddons';
import { focusFieldClassName, focusRingClassName } from '@/lib/controlState';
import { amountOf, cart, MOST, priceOf, useCart, useLoaded, useWishList, wishList, type ListItem } from '@/lib/shop-lists';
import { cn } from '@/lib/utils';

/**
 * A shop's cart, wish list and account pages, and the parts a product page places (the Add to cart button, the
 * heart, the cart's count on the header icon). The cart and the wish list work in the visitor's browser
 * (lib/shop-lists.ts). Checkout and signing in are the steps that would send, so until the site goes live each says
 * nothing was sent and offers the phone, as the enquiry form and the chat do. The account forms are the original's,
 * field for field, and send nothing: their fields have no names, so not even the browser's own fallback carries them.
 *
 * Every address given to these parts is already as the site serves it (helpers.href, helpers.asset).
 */

/** Who to call instead, and the store to come into where customers walk in. */
export interface Reach {
  name: string;
  phone: string;
  phoneHref: string;
  visit?: string;
}

const TEXT_LINK = 'font-strong text-text-action underline-offset-4 hover:underline';

/** A note that takes the focus when it appears, so a screen reader reads it. */
function Note({ children }: { children: ReactNode }) {
  const note = useRef<HTMLDivElement>(null);
  useEffect(() => note.current?.focus(), []);
  return (
    <div ref={note} tabIndex={-1} role="status" className="grid gap-s outline-none">
      {children}
    </div>
  );
}

function CallButton({ reach, kind = 'primary' }: { reach: Reach; kind?: 'primary' | 'secondary' }) {
  return (
    <a href={reach.phoneHref} className={cn(BUTTON[kind], 'w-full')}>
      <Icon.phone className="size-4" aria-hidden="true" />
      Call {reach.phone}
    </a>
  );
}

/** One fewer, the number, one more. */
function Quantity({ value, onChange, label }: { value: number; onChange: (value: number) => void; label: string }) {
  const id = useId();
  const step = cn('grid w-[var(--tap-min)] shrink-0 place-items-center text-text-primary hover:text-text-action disabled:opacity-40', focusRingClassName);
  return (
    <div className="inline-flex min-h-[var(--tap-min)] items-stretch overflow-hidden rounded-md border border-border-strong bg-surface-page">
      <button type="button" className={step} disabled={value <= 1} onClick={() => onChange(value - 1)} aria-label={`One fewer: ${label}`}>
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        max={MOST}
        value={value}
        onChange={(e) => onChange(Math.min(MOST, Math.max(1, Math.round(e.target.valueAsNumber) || 1)))}
        className={cn(
          'w-12 border-x border-border-default bg-surface-page text-center text-body text-text-primary [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
          focusRingClassName,
        )}
      />
      <button type="button" className={step} disabled={value >= MOST} onClick={() => onChange(value + 1)} aria-label={`One more: ${label}`}>
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export interface Choice {
  name: string;
  price?: string;
  outOfStock?: boolean;
}

/** The stock alert an out-of-stock product offers (StockAlert, ShopAddons.tsx): its words, who to call, the shop's country. */
export interface Notify {
  words: StockAlertWords;
  reach: Reach;
  country?: string;
}

/**
 * A product page's buy controls: its choices where it has more than one (each with its own price and stock), the
 * quantity, and Add to cart, which says what went in with a link to the cart. Out of stock, it cannot be added. With
 * `notify`, an out-of-stock product, or an out-of-stock choice (which can then be chosen), shows the stock alert above
 * the button, as the original does.
 */
export function AddToCart({
  item,
  choices,
  choiceLabel,
  outOfStock,
  cartHref,
  notify,
}: {
  item: ListItem;
  choices?: Choice[];
  choiceLabel?: string;
  outOfStock?: boolean;
  cartHref: string;
  notify?: Notify;
}) {
  const loaded = useLoaded();
  const group = useId();
  const firstInStock = choices ? choices.findIndex((c) => !c.outOfStock) : -1;
  const [chosen, setChosen] = useState(firstInStock >= 0 ? firstInStock : notify && choices?.length ? 0 : -1);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const choice = choices?.[chosen];
  const none = Boolean(outOfStock) || (choices ? firstInStock < 0 : false) || Boolean(choice?.outOfStock);

  const add = () => {
    const line: ListItem = { ...item, key: choice ? `${item.key}#${choice.name}` : item.key, price: choice?.price ?? item.price, ...(choice ? { choice: choice.name } : {}) };
    const done = cart.add(line, quantity);
    setFailed(!done);
    setAdded(done ? `${quantity} × ${item.name}${choice ? ` (${choice.name})` : ''}` : null);
  };

  return (
    <div className="grid gap-s">
      {choices && choices.length > 1 && (
        <fieldset className="m-0 grid min-w-0 gap-xs border-0 p-0">
          <legend className="mb-xs p-0 text-body font-strong text-text-primary">{choiceLabel ?? 'Choose one'}</legend>
          {choices.map((c, at) => (
            <label
              key={c.name}
              className={cn(
                'flex min-h-[var(--tap-min)] items-center gap-s rounded-md border px-s py-xs text-body',
                at === chosen ? 'border-action-primary bg-surface-muted' : 'border-border-default',
                c.outOfStock ? (notify ? 'cursor-pointer text-text-muted' : 'cursor-not-allowed text-text-muted') : 'cursor-pointer',
              )}
            >
              <input type="radio" name={group} checked={at === chosen} disabled={c.outOfStock && !notify} onChange={() => setChosen(at)} className="size-4 shrink-0 accent-action-primary" />
              <span className="min-w-0 flex-1 text-text-primary">{c.name}</span>
              {c.outOfStock ? <span className="text-body-sm font-strong">Out of stock</span> : c.price && <span className="font-strong text-text-primary">{c.price}</span>}
            </label>
          ))}
        </fieldset>
      )}
      {notify && none && (
        <StockAlert
          key={choice?.name ?? ''}
          words={notify.words}
          product={item.name}
          choice={choices && choices.length > 1 ? choice?.name : undefined}
          country={notify.country}
          reach={notify.reach}
        />
      )}
      <div className="flex flex-wrap items-stretch gap-s">
        {!none && <Quantity value={quantity} onChange={setQuantity} label={`Quantity of ${item.name}`} />}
        <button type="button" disabled={!loaded || none} onClick={add} className={cn(BUTTON.primary, 'min-w-48 flex-1 disabled:cursor-not-allowed disabled:opacity-60')}>
          <ShoppingCart className="size-4" aria-hidden="true" />
          {none ? 'Out of stock' : 'Add to cart'}
        </button>
      </div>
      <p role="status" className="m-0 text-body-sm text-text-secondary empty:hidden">
        {added && (
          <>
            Added to your cart: {added}.{' '}
            <Link href={cartHref} className={TEXT_LINK}>
              View cart
            </Link>
          </>
        )}
        {failed && 'This browser is not keeping anything for this site, so it cannot hold a cart.'}
      </p>
    </div>
  );
}

/** The number of things in the cart, on the header's cart icon (which must be `relative`); nothing when it is empty. */
export function CartCount() {
  const count = useCart().reduce((sum, line) => sum + line.quantity, 0);
  if (!count) return null;
  return (
    <>
      <span aria-hidden="true" className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-action-primary px-1 text-caption leading-none font-strong text-text-on-brand">
        {count > MOST ? `${MOST}+` : count}
      </span>
      <span className="sr-only">
        , {count} {count === 1 ? 'item' : 'items'}
      </span>
    </>
  );
}

/** The heart: saves a product to the wish list, or takes it off. `card` sits on a product card; `panel` is a full button. */
export function WishButton({ item, variant = 'card' }: { item: ListItem; variant?: 'card' | 'panel' }) {
  const loaded = useLoaded();
  const saved = useWishList().some((i) => i.key === item.key);
  if (variant === 'panel') {
    return (
      <button type="button" aria-pressed={saved} disabled={!loaded} onClick={() => wishList.toggle(item)} className={cn(BUTTON.secondary, 'w-full')}>
        <Heart className={cn('size-4', saved && 'fill-current')} aria-hidden="true" />
        {saved ? 'Saved to wish list' : 'Save to wish list'}
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={`Save ${item.name} to the wish list`}
      disabled={!loaded}
      onClick={() => wishList.toggle(item)}
      className={cn('grid size-[var(--tap-min)] place-items-center rounded-full bg-surface-page text-text-primary shadow-s hover:text-text-action', focusRingClassName)}
    >
      <Heart className={cn('size-5', saved && 'fill-current text-text-danger')} aria-hidden="true" />
    </button>
  );
}

function Thumb({ image, className }: { image?: ListItem['image']; className: string }) {
  if (!image) return <span className={cn('block bg-surface-muted', className)} />;
  // eslint-disable-next-line @next/next/no-img-element -- a picture the visitor saved: its address is only known in the browser.
  return <img src={image.src} alt="" loading="lazy" decoding="async" className={cn('bg-surface-page object-contain', className)} />;
}

/** Holds the place while the browser reads the visitor's list, so the page does not jump. */
const Loading = () => <div aria-busy="true" className="min-h-40" />;

function Empty({ title, text, browse }: { title: string; text?: string; browse: { label: string; href: string } }) {
  return (
    <div className="grid justify-items-start gap-m">
      <p className="m-0 text-lead font-strong text-text-primary">{title}</p>
      {text && <p className="m-0 text-body text-text-secondary">{text}</p>}
      <Link href={browse.href} className={BUTTON.primary}>
        {browse.label}
      </Link>
    </div>
  );
}

/**
 * The cart page: each line with its picture, name, choice, price, quantity and Remove; the subtotal; Check out. With
 * nothing in it, it says so and leads back to the products. `shipping`: the shipping calculator, under the lines
 * (ShippingCalculator, ShopAddons.tsx).
 */
export function CartView({
  reach,
  browse,
  shipping,
}: {
  reach: Reach;
  browse: { label: string; href: string };
  shipping?: { words: ShippingWords; countries: ShippingCountry[] };
}) {
  const loaded = useLoaded();
  const lines = useCart();
  const [checkingOut, setCheckingOut] = useState(false);
  if (!loaded) return <Loading />;
  if (!lines.length) return <Empty title="Your cart is empty." browse={browse} />;

  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const priced = lines.filter((line) => amountOf(line.price) !== null);
  const subtotal = priced.reduce((sum, line) => sum + amountOf(line.price)! * line.quantity, 0);
  return (
    <div className="grid items-start gap-l lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-2xl">
      <div className="grid min-w-0 gap-l">
        <ul aria-label="Your cart" className="m-0 grid list-none divide-y divide-border-default border-y border-border-default p-0">
          {lines.map((line) => {
            const amount = amountOf(line.price);
            return (
              <li key={line.key} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-m gap-y-s py-m sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:items-center">
                <Thumb image={line.image} className="aspect-square w-full rounded-md border border-border-default" />
                <div className="min-w-0">
                  <Link href={line.href} className="font-strong text-text-primary hover:text-text-action">
                    {line.name}
                  </Link>
                  {line.choice && <p className="m-0 text-body-sm text-text-secondary">{line.choice}</p>}
                  {line.price && <p className="m-0 text-body-sm text-text-muted">{line.price} each</p>}
                </div>
                <div className="col-start-2 flex flex-wrap items-center gap-x-m gap-y-xs sm:col-start-3 sm:justify-end">
                  <Quantity value={line.quantity} onChange={(q) => cart.setQuantity(line.key, q)} label={`Quantity of ${line.name}`} />
                  {amount !== null && <span className="min-w-20 font-strong text-text-primary sm:text-right">{priceOf(amount * line.quantity, line.price)}</span>}
                  <button type="button" onClick={() => cart.remove(line.key)} className={cn('min-h-[var(--tap-min)] text-body-sm', TEXT_LINK, focusRingClassName)}>
                    Remove<span className="sr-only"> {line.name}</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        {shipping && <ShippingCalculator words={shipping.words} countries={shipping.countries} reach={reach} />}
      </div>

      <div className="grid gap-m rounded-lg border border-border-default bg-surface-page p-m shadow-s sm:p-l">
        <dl className="m-0 flex flex-wrap items-baseline justify-between gap-x-m text-body">
          <dt className="font-strong text-text-primary">
            Subtotal ({count} {count === 1 ? 'item' : 'items'})
          </dt>
          <dd className="m-0 text-title-sm font-heavy text-text-primary">{priceOf(subtotal, priced[0]?.price)}</dd>
        </dl>
        {priced.length < lines.length && <p className="m-0 text-body-sm text-text-muted">Items without a price are not in the subtotal.</p>}
        {checkingOut ? (
          <Note>
            <p className="m-0 text-body text-text-primary">
              Checkout can&rsquo;t take orders yet, so nothing has been ordered. To buy these, call {reach.name} on {reach.phone}
              {reach.visit ? ` or come into the store at ${reach.visit}` : ''}.
            </p>
            <CallButton reach={reach} />
          </Note>
        ) : (
          <button type="button" onClick={() => setCheckingOut(true)} className={cn(BUTTON.primary, 'w-full')}>
            Check out
          </button>
        )}
        <Link href={browse.href} className={cn('text-center text-body-sm', TEXT_LINK)}>
          {browse.label}
        </Link>
      </div>
    </div>
  );
}

/** A mailto link holding the saved products' names and addresses, for the visitor's own mail app to send. */
function shareHref(items: ListItem[], subject: string): string {
  const lines = items.map((item) => `${item.name}${item.choice ? ` (${item.choice})` : ''}${item.price ? `, ${item.price}` : ''}\n${new URL(item.href, window.location.origin).href}`);
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n\n'))}`;
}

/**
 * The wish list page: the saved products as cards, each with Add to cart and Remove, and a link that shares the list
 * by email (`share`: the link's words), sent from the visitor's own mail app. With none saved, it says how to save one.
 */
export function WishListView({ browse, share, cartHref }: { browse: { label: string; href: string }; share?: string; cartHref: string }) {
  const loaded = useLoaded();
  const items = useWishList();
  const [added, setAdded] = useState<string | null>(null);
  if (!loaded) return <Loading />;
  if (!items.length) return <Empty title="Nothing saved yet." text="Press the heart on any product to keep it here for later." browse={browse} />;
  const add = (item: ListItem) => setAdded(cart.add(item, 1) ? item.name : null);
  return (
    <div className="grid gap-m">
      <ul aria-label="Your wish list" className="m-0 grid list-none grid-cols-2 gap-s p-0 sm:grid-cols-3 sm:gap-m lg:grid-cols-4">
        {items.map((item) => (
          <li key={item.key} className="flex flex-col overflow-hidden rounded-lg border border-border-default bg-surface-page">
            <Link href={item.href} className={cn('group flex flex-1 flex-col', focusRingClassName)}>
              <Thumb image={item.image} className="aspect-square w-full p-s" />
              <span className="flex flex-1 flex-col gap-2xs border-t border-border-default p-s sm:p-m">
                <span className="text-body-sm leading-snug font-strong text-text-primary group-hover:text-text-action sm:text-body">{item.name}</span>
                {item.choice && <span className="text-body-sm text-text-secondary">{item.choice}</span>}
                {item.price && <span className="font-heavy text-text-primary">{item.price}</span>}
              </span>
            </Link>
            <div className="grid gap-2xs border-t border-border-default p-s">
              <button type="button" onClick={() => add(item)} className={cn(BUTTON.primary, 'w-full px-s text-body-sm')}>
                <ShoppingCart className="size-4" aria-hidden="true" />
                Add to cart<span className="sr-only">: {item.name}</span>
              </button>
              <button type="button" onClick={() => wishList.remove(item.key)} className={cn('min-h-[var(--tap-min)] text-body-sm', TEXT_LINK, focusRingClassName)}>
                Remove<span className="sr-only"> {item.name}</span>
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p role="status" className="m-0 text-body-sm text-text-secondary empty:hidden">
        {added && (
          <>
            Added to your cart: {added}.{' '}
            <Link href={cartHref} className={TEXT_LINK}>
              View cart
            </Link>
          </>
        )}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-m">
        <p className="m-0 text-body-sm text-text-muted">Your wish list is kept on this device.</p>
        {share && (
          <a href={shareHref(items, share)} className={cn('inline-flex items-center gap-xs text-body-sm', TEXT_LINK)}>
            <Mail className="size-4" aria-hidden="true" />
            {share}
          </a>
        )}
      </div>
    </div>
  );
}

/** A field of an account form, its words as the original has them. */
export interface AccountField {
  label: string;
  type: 'text' | 'email' | 'password';
  required?: boolean;
  autocomplete?: string;
}

export interface AccountFormProps {
  action: 'sign-in' | 'create';
  title?: string;
  text?: string;
  fields: AccountField[];
  button: string;
  /** Sign-in's reset form, opened in place: its link's words, its line, its field's label, its button, Cancel. */
  forgot?: { label: string; text: string; field: string; button: string; cancel: string };
  /** The panel beside sign-in that leads to creating an account. */
  aside?: { title: string; text: string; link: { label: string; href: string } };
  /** A plain link under the form ("Return to Store"). */
  link?: { label: string; href: string };
  reach: Reach;
}

const FIELD = `block min-h-[var(--tap-min)] w-full rounded-md border border-border-strong bg-surface-page px-m py-s text-body text-text-primary ${focusFieldClassName}`;

/** The browser's autofill hint for a field: the sign-in's email is the username; a new account's password is new. */
function autofill(field: AccountField, action: AccountFormProps['action']): string | undefined {
  if (field.autocomplete) return field.autocomplete;
  if (field.type === 'password') return action === 'sign-in' ? 'current-password' : 'new-password';
  if (field.type === 'email') return action === 'sign-in' ? 'username' : 'email';
  if (/first|given/i.test(field.label)) return 'given-name';
  if (/last|surname|family/i.test(field.label)) return 'family-name';
  return undefined;
}

function Field({ field, action }: { field: AccountField; action: AccountFormProps['action'] }) {
  const id = useId();
  return (
    <div className="grid gap-2xs">
      <label htmlFor={id} className="text-body font-strong text-text-primary">
        {field.label}
      </label>
      {/* No name: a field without one is never sent, even by a submit before the page has loaded. */}
      <input id={id} type={field.type} required={field.required} autoComplete={autofill(field, action)} spellCheck={field.type === 'text' ? undefined : false} className={FIELD} />
    </div>
  );
}

/**
 * Sign in, or create an account: the original's form, field for field, with its words. It checks what is typed as a
 * live form would (required fields, an email address), then sends nothing: the password is cleared and a line says
 * nothing was sent, with the phone. Sign-in's "Forgot your password?" opens the reset form in its place, as the
 * original's does; `aside` sits beside it and leads to creating an account.
 */
export function AccountForm({ action, title, text, fields, button, forgot, aside, link, reach }: AccountFormProps) {
  const loaded = useLoaded();
  const [view, setView] = useState<'form' | 'forgot'>('form');
  const [tried, setTried] = useState<'form' | 'forgot' | null>(null);
  const resetId = useId();

  const submit = (event: FormEvent<HTMLFormElement>, which: 'form' | 'forgot') => {
    event.preventDefault();
    for (const input of event.currentTarget.querySelectorAll<HTMLInputElement>('input[type="password"]')) input.value = '';
    setTried(which);
  };
  const said =
    tried === 'forgot'
      ? 'This form can’t send emails yet, so no reset email was sent.'
      : action === 'sign-in'
        ? 'This form can’t sign you in yet, so nothing was sent.'
        : 'This form can’t create accounts yet, so nothing was sent and no account was made.';
  const notSent = tried && (
    <p role="status" className="m-0 rounded-md border border-border-default bg-surface-muted px-m py-s text-body-sm text-text-primary">
      {said} For anything about an order, call {reach.name} on{' '}
      <a href={reach.phoneHref} className={cn('whitespace-nowrap', TEXT_LINK)}>
        {reach.phone}
      </a>
      .
    </p>
  );
  const submitClass = cn(BUTTON.primary, 'w-full disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto');

  const card = (
    <div className="grid content-start gap-m rounded-lg border border-border-default bg-surface-page p-m shadow-s sm:p-l">
      {view === 'forgot' && forgot ? (
        <form onSubmit={(e) => submit(e, 'forgot')} className="grid gap-m" aria-labelledby={resetId}>
          {title && (
            <h2 id={resetId} className="m-0 text-title-sm font-heavy text-text-primary">
              {title}
            </h2>
          )}
          <p className="m-0 text-body text-text-secondary">{forgot.text}</p>
          <Field field={{ label: forgot.field, type: 'email', required: true, autocomplete: 'email' }} action={action} />
          <div className="flex flex-wrap items-center gap-m">
            <button type="submit" disabled={!loaded} className={submitClass}>
              {forgot.button}
            </button>
            <button type="button" onClick={() => (setView('form'), setTried(null))} className={cn('min-h-[var(--tap-min)] text-body', TEXT_LINK, focusRingClassName)}>
              {forgot.cancel}
            </button>
          </div>
          {notSent}
        </form>
      ) : (
        <form onSubmit={(e) => submit(e, 'form')} className="grid gap-m">
          {title && <h2 className="m-0 text-title-sm font-heavy text-text-primary">{title}</h2>}
          {text && <p className="m-0 text-body text-text-secondary">{text}</p>}
          {fields.map((field) => (
            <Field key={field.label} field={field} action={action} />
          ))}
          <div className="flex flex-wrap items-center gap-x-m gap-y-s">
            <button type="submit" disabled={!loaded} className={submitClass}>
              {button}
            </button>
            {forgot && (
              <button type="button" onClick={() => (setView('forgot'), setTried(null))} className={cn('min-h-[var(--tap-min)] text-body', TEXT_LINK, focusRingClassName)}>
                {forgot.label}
              </button>
            )}
          </div>
          {notSent}
          {link && (
            <Link href={link.href} className={cn('w-fit text-body-sm', TEXT_LINK)}>
              {link.label}
            </Link>
          )}
        </form>
      )}
    </div>
  );

  if (!aside) return <div className="mx-auto w-full max-w-[36rem]">{card}</div>;
  return (
    <div className="grid items-start gap-l md:grid-cols-2 md:gap-2xl">
      {card}
      <div className="grid content-start justify-items-start gap-m rounded-lg bg-surface-muted p-m sm:p-l">
        <h2 className="m-0 text-title-sm font-heavy text-text-primary">{aside.title}</h2>
        <p className="m-0 text-body text-text-secondary">{aside.text}</p>
        <Link href={aside.link.href} className={BUTTON.secondary}>
          {aside.link.label}
        </Link>
      </div>
    </div>
  );
}
