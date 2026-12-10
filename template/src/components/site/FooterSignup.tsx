'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';

import { BUTTON } from '@/components/site/buttons';
import { PrivacyLine } from '@/components/site/PrivacyLine';
import { HEADING_FACE } from '@/components/site/sections';
import { focusFieldClassName } from '@/lib/controlState';
import { sendEvent } from '@/lib/measure';
import type { FooterSignupSettings } from '@/lib/site-content';
import { cn } from '@/lib/utils';

/**
 * Until live it sends nothing: no action, no request, and the button stays disabled until hydrated, so an early submit
 * can't fall back to a GET. `post` (live mode only) makes it a plain post to the original's own service, so the list
 * stays where the business keeps it. That path is unproven against a real service.
 */

const FIELD = `block min-h-[var(--tap-min)] w-full rounded-md border border-border-strong bg-surface-page px-m py-s text-body text-text-primary ${focusFieldClassName}`;

const noop = () => () => {};

export function FooterSignup({
  title,
  text,
  label = 'Email address',
  button = 'Subscribe',
  privacy,
  post,
}: Pick<FooterSignupSettings, 'title' | 'text' | 'label' | 'button'> & { privacy: string; post?: FooterSignupSettings['send'] }) {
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
          <PrivacyLine href={privacy} />
        </form>
      )}
    </div>
  );
}
