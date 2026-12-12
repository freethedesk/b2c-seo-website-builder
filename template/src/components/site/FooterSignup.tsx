'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';

import { Button } from '@/components/common/button';
import { Input } from '@/components/common/input';
import { Label } from '@/components/common/label';
import { PrivacyLine } from '@/components/site/PrivacyLine';
import { HEADING_FACE } from '@/components/site/sections';
import { FIELD_MAX, fieldProblem } from '@/lib/forms';
import { sendEvent } from '@/lib/measure';
import type { FooterSignupSettings } from '@/lib/site-content';
import { cn } from '@/lib/utils';

/**
 * Until live it sends nothing: no action, no request, and the button stays disabled until hydrated, so an early submit
 * can't fall back to a GET. `post` (live mode only) makes it a plain post to the original's own service, so the list
 * stays where the business keeps it. That path is unproven against a real service.
 *
 * One field, so a problem is said under it, not in a list at the top; focus goes back to the field.
 */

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
  const box = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (sent) note.current?.focus();
  }, [sent]);

  function submit(event: FormEvent<HTMLFormElement>) {
    const problem = fieldProblem({ name: 'email', label, type: 'email', required: true }, [box.current?.value ?? '']);
    setError(problem?.message ?? '');
    if (problem) {
      event.preventDefault();
      box.current?.focus();
      return;
    }
    if (post) {
      sendEvent('newsletter_signup');
      return;
    }
    event.preventDefault();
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
        <form onSubmit={submit} noValidate method={post ? 'post' : undefined} action={post?.action} aria-labelledby={`${id}-title`} className="grid gap-2xs">
          {post && Object.entries(post.fields ?? {}).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
          <Label htmlFor={`${id}-email`}>{label}</Label>
          <div className="flex flex-col gap-s sm:flex-row">
            <Input
              ref={box}
              id={`${id}-email`}
              type="email"
              name={post?.emailName ?? 'email'}
              required
              autoComplete="email"
              maxLength={FIELD_MAX.email}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
              onChange={() => setError('')}
            />
            <Button type="submit" disabled={!post && !hydrated}>
              {button}
            </Button>
          </div>
          {error && (
            <p id={`${id}-error`} className="m-0 text-body-sm font-strong text-text-danger">
              {error}
            </p>
          )}
          <PrivacyLine href={privacy} />
        </form>
      )}
    </div>
  );
}
