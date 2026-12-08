'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';

import { BUTTON } from '@/components/site/buttons';
import { HEADING_FACE } from '@/components/site/sections';
import { focusFieldClassName } from '@/lib/controlState';
import { sendEvent } from '@/lib/measure';
import type { FooterSignupSettings } from '@/lib/site-content';
import { cn } from '@/lib/utils';

/**
 * The sign-up box at the top of the footer: the original's own heading and line, one email field and a button.
 * Until the site goes live it sends nothing, as the enquiry form does: a submit is checked by the browser, then the
 * box gives way to a note saying no one was signed up. There is no action and no request of any kind, and the button
 * is disabled until the page is hydrated, so a submit before then cannot fall back to the browser's GET.
 *
 * `post` is the going-live switch, and nothing passes it yet: the settings' `send`, which makes the form a plain
 * post to the service the original uses (its address, its name for the email field, its hidden fields). That path
 * is unproven: it has not been run against a real service. Until it is passed, the service's address is not in the
 * page at all.
 */

const FIELD = `block min-h-[var(--tap-min)] w-full rounded-md border border-border-strong bg-surface-page px-m py-s text-body text-text-primary ${focusFieldClassName}`;

const noop = () => () => {};

export function FooterSignup({
  title,
  text,
  label = 'Email address',
  button = 'Subscribe',
  post,
}: Pick<FooterSignupSettings, 'title' | 'text' | 'label' | 'button'> & { post?: FooterSignupSettings['send'] }) {
  const id = useId();
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const [sent, setSent] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (sent) note.current?.focus();
  }, [sent]);

  function submit(event: FormEvent<HTMLFormElement>) {
    if (post) {
      sendEvent('newsletter_signup');
      return;
    }
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    sendEvent('newsletter_signup');
    setSent(true);
  }

  return (
    <div className="grid items-center gap-l lg:grid-cols-2 lg:gap-2xl">
      <div className="grid gap-xs">
        {/* Not a heading: it is on every page, and a page's outline is its own content. The form is named by it. */}
        <p id={`${id}-title`} className={cn('m-0 text-title-sm leading-tight font-heavy tracking-(--site-heading-tracking) text-text-primary', HEADING_FACE)}>
          {title}
        </p>
        {text && <p className="m-0 max-w-copy text-body text-text-muted">{text}</p>}
      </div>
      {sent ? (
        <p ref={note} tabIndex={-1} role="status" className="m-0 text-body text-text-primary outline-none">
          Thanks. Sign-ups aren&rsquo;t open yet, so you have not been added to the list.
        </p>
      ) : (
        <form onSubmit={submit} method={post ? 'post' : undefined} action={post?.action} aria-labelledby={`${id}-title`} className="grid gap-2xs">
          {post && Object.entries(post.fields ?? {}).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
          <label htmlFor={`${id}-email`} className="text-body-sm font-strong text-text-primary">
            {label}
          </label>
          <div className="flex flex-col gap-s sm:flex-row">
            <input id={`${id}-email`} type="email" name={post?.emailName ?? 'email'} required autoComplete="email" className={FIELD} />
            <button type="submit" disabled={!post && !hydrated} className={BUTTON.primary}>
              {button}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
