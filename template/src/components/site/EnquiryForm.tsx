'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';

import { BUTTON } from '@/components/site/buttons';
import { Icon } from '@/components/site/icons';
import { linksPage, PrivacyLine } from '@/components/site/PrivacyLine';
import type { EnquiryField, EnquiryFormSettings } from '@/lib/business';
import { focusFieldClassName } from '@/lib/controlState';
import { ELAPSED_FIELD, PAGE_FIELD, TRAP_FIELD, TURNSTILE_FIELD, TURNSTILE_SCRIPT } from '@/lib/forms';
import { sendEvent } from '@/lib/measure';
import { siteHref } from '@/lib/paths';
import { cn } from '@/lib/utils';

/**
 * The live site's enquiry form, field for field. In a preview it sends nothing: no action, no fetch; the button stays
 * disabled until hydrated, so an early submit can't fall back to a GET. Live, with `send`, it posts with the spam
 * checks' fields, and with `turnstile` loads Cloudflare's check that a person is sending; a failure keeps the form
 * filled in.
 */

const FIELD = `block min-h-[var(--tap-min)] w-full rounded-md border border-border-strong bg-surface-page px-m py-s text-body text-text-primary ${focusFieldClassName}`;

const noop = () => () => {};

/** Underlined in the text colour: the card sits on a dark band, which sets the action colour for a dark ground. */
function withLinks(text: string) {
  const parts = text.split(/\[([^\]]+)\]\(([^)\s]+)\)/g);
  if (parts.length === 1) return text;
  return parts.map((part, at) => {
    if (at % 3 === 0) return part;
    if (at % 3 === 2) return null;
    const to = parts[at + 1];
    const outside = /^https?:/.test(to);
    return (
      <a key={at} href={outside ? to : siteHref('', to)} {...(outside ? { target: '_blank', rel: 'nofollow noopener' } : {})} className="font-strong text-text-primary underline underline-offset-2">
        {part}
      </a>
    );
  });
}

export function EnquiryForm({
  form,
  businessName,
  phone,
  phoneHref,
  privacy,
  email,
  send,
  defaultValues = {},
  turnstile,
}: {
  form: EnquiryFormSettings;
  businessName: string;
  phone: string;
  phoneHref: string;
  /** The privacy page's path: a line under the button links it, unless a field's words already do. */
  privacy: string;
  email?: string;
  /** Where the form posts on a live site (`enquiryEndpoint(business)`). Absent: a preview, which sends nothing. */
  send?: string;
  /** Answers the form starts with, by field name (a select's must be one of its options); absent: all blank. */
  defaultValues?: Record<string, string>;
  /** Turnstile's site key (`turnstileSiteKey(business)`), only with `send`. Absent: no widget, nothing loaded. */
  turnstile?: string;
}) {
  const id = useId();
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  // Each failed send spends the Turnstile token, so the widget runs again.
  const [tries, setTries] = useState(0);
  const challenge = send ? turnstile : undefined;
  const note = useRef<HTMLDivElement>(null);
  const failure = useRef<HTMLDivElement>(null);
  const opened = useRef(0);

  useEffect(() => {
    opened.current = Date.now();
  }, []);

  useEffect(() => {
    if (sent) note.current?.focus();
  }, [sent]);

  useEffect(() => {
    if (problem) failure.current?.focus();
  }, [problem]);

  async function post(target: HTMLFormElement, to: string) {
    const data = new FormData(target);
    data.set(ELAPSED_FIELD, String(Date.now() - opened.current));
    data.set(PAGE_FIELD, window.location.pathname);
    if (challenge && !data.get(TURNSTILE_FIELD)) {
      setProblem("Wait for the check that you're a person to finish, then send it again.");
      return;
    }
    setSending(true);
    setProblem('');
    try {
      const response = await fetch(to, { method: 'POST', body: data, headers: { accept: 'application/json' } });
      const answer = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (response.ok && answer.ok) {
        sendEvent('generate_lead', { lead_source: 'enquiry form' });
        setSent(true);
      } else {
        setProblem(answer.message ?? 'The message could not be sent.');
        setTries((n) => n + 1);
      }
    } catch {
      setProblem('The message could not be sent: the connection failed.');
      setTries((n) => n + 1);
    } finally {
      setSending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    if (send) {
      if (!sending) void post(event.currentTarget, send);
      return;
    }
    // The event carries nothing the visitor typed.
    sendEvent('generate_lead', { lead_source: 'enquiry form' });
    setSent(true);
  }

  if (sent) {
    return (
      <div ref={note} tabIndex={-1} role="status" className="grid gap-m outline-none">
        <p className="m-0 text-lead text-text-primary">
          {send ? (
            <>Thanks. Your message has been sent to {businessName}.</>
          ) : (
            (form.sentNote ?? (
              <>
                Thanks. This form can&rsquo;t send messages yet, so {businessName} has not received it. Call or email
                instead.
              </>
            ))
          )}
        </p>
        <div>
          <a href={phoneHref} className={BUTTON.primary}>
            <Icon.phone className="size-4" aria-hidden="true" />
            Call {phone}
          </a>
        </div>
      </div>
    );
  }

  const anyRequired = form.fields.some((f) => f.required);
  const linked = form.fields.some((f) => linksPage(`${f.label} ${f.hint ?? ''}`, privacy));
  return (
    <form onSubmit={submit} aria-busy={sending || undefined} className="grid gap-m sm:grid-cols-2">
      {send && <Trap />}
      {anyRequired && (
        <p className="m-0 text-body-sm text-text-muted sm:col-span-2">
          <span aria-hidden="true">* </span>Required
        </p>
      )}
      {form.fields.map((field) => (
        <Field key={field.name} field={field} id={`${id}-${field.name}`} defaultValue={defaultValues[field.name]} />
      ))}
      {problem && (
        <div ref={failure} tabIndex={-1} role="alert" className="grid gap-2xs rounded-md border border-border-strong p-m text-body text-text-primary outline-none sm:col-span-2">
          <p className="m-0 font-strong">{problem}</p>
          <p className="m-0">
            Call{' '}
            <a href={phoneHref} className="font-strong text-text-action underline underline-offset-2">
              {phone}
            </a>
            {email && (
              <>
                {' '}or email{' '}
                <a href={`mailto:${email}`} className="font-strong [overflow-wrap:anywhere] text-text-action underline underline-offset-2">
                  {email}
                </a>
              </>
            )}
            , or try again.
          </p>
        </div>
      )}
      {challenge && <Challenge siteKey={challenge} tries={tries} />}
      <div className="sm:col-span-2">
        <button type="submit" disabled={!hydrated || sending} className={cn(BUTTON.primary, 'cursor-pointer disabled:cursor-wait disabled:opacity-55')}>
          {form.submitLabel}
        </button>
      </div>
      {!linked && <PrivacyLine href={privacy} className="sm:col-span-2" />}
    </form>
  );
}

interface TurnstileApi {
  render(box: HTMLElement, options: { sitekey: string; theme?: 'auto' | 'light' | 'dark'; size?: 'normal' | 'flexible' | 'compact' }): string | undefined;
  reset(id: string): void;
  remove(id: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let turnstileLoading: Promise<TurnstileApi | undefined> | undefined;

/** Cloudflare's script, once per page, the first time a live form with a site key is drawn. */
function loadTurnstile(): Promise<TurnstileApi | undefined> {
  turnstileLoading ??= new Promise((resolve) => {
    if (window.turnstile) return resolve(window.turnstile);
    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT;
    script.async = true;
    script.onload = () => resolve(window.turnstile);
    script.onerror = () => {
      turnstileLoading = undefined;
      resolve(undefined);
    };
    document.head.appendChild(script);
  });
  return turnstileLoading;
}

/**
 * Cloudflare Turnstile's widget: most visitors see it pass by itself; a doubtful one gets a box to tick. It puts its
 * token in the form as `cf-turnstile-response`, which the worker checks with Cloudflare.
 */
function Challenge({ siteKey, tries }: { siteKey: string; tries: number }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | undefined>(undefined);

  useEffect(() => {
    let gone = false;
    void loadTurnstile().then((api) => {
      if (gone || !api || !box.current) return;
      widget.current = api.render(box.current, { sitekey: siteKey, theme: 'light', size: 'flexible' });
    });
    return () => {
      gone = true;
      if (widget.current !== undefined) window.turnstile?.remove(widget.current);
      widget.current = undefined;
    };
  }, [siteKey]);

  useEffect(() => {
    if (tries && widget.current !== undefined) window.turnstile?.reset(widget.current);
  }, [tries]);

  return <div ref={box} data-turnstile="" className="min-h-[65px] sm:col-span-2" />;
}

/** Hidden from sight, screen readers, the tab order and autofill: only a bot types in it. */
function Trap() {
  return (
    <div aria-hidden="true" className="sr-only">
      <label>
        Leave this empty
        <input type="text" name={TRAP_FIELD} defaultValue="" tabIndex={-1} autoComplete="off" />
      </label>
    </div>
  );
}

function Mark({ required }: { required?: boolean }) {
  return required ? <span aria-hidden="true" className="text-text-danger"> *</span> : null;
}

function Field({ field, id, defaultValue }: { field: EnquiryField; id: string; defaultValue?: string }) {
  if (field.type === 'radio' || field.type === 'checkboxes') return <ChoiceGroup field={field} id={id} />;
  if (field.type === 'checkbox') {
    return (
      <label htmlFor={id} className="flex min-h-[var(--tap-min)] cursor-pointer items-start gap-s text-body-sm text-text-secondary sm:col-span-2">
        <input
          id={id}
          name={field.name}
          type="checkbox"
          required={field.required}
          aria-describedby={field.hint ? `${id}-hint` : undefined}
          className="mt-3xs size-5 shrink-0 cursor-pointer accent-action-primary"
        />
        <span>
          {withLinks(field.label)}
          <Mark required={field.required} />
          {field.hint && (
            <span id={`${id}-hint`} className="mt-3xs block text-text-muted">
              {withLinks(field.hint)}
            </span>
          )}
        </span>
      </label>
    );
  }
  const common = {
    id,
    name: field.name,
    required: field.required,
    autoComplete: field.autoComplete,
    placeholder: field.placeholder,
    'aria-describedby': field.hint ? `${id}-hint` : undefined,
  };
  return (
    <div className={cn('grid content-start gap-2xs', !field.half && 'sm:col-span-2')}>
      <label htmlFor={id} className="text-body-sm font-strong text-text-primary">
        {field.label}
        <Mark required={field.required} />
      </label>
      {field.type === 'textarea' ? (
        <textarea {...common} defaultValue={defaultValue} rows={5} className={cn(FIELD, 'resize-y')} />
      ) : field.type === 'select' ? (
        // A blank first choice, so nothing is picked for the visitor and a required select can be left unanswered.
        <select {...common} defaultValue={defaultValue && field.options?.includes(defaultValue) ? defaultValue : ''} className={cn(FIELD, 'cursor-pointer')}>
          <option value="">Choose one</option>
          {(field.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : field.type === 'file' ? (
        // A native file picker (plans, photos); nothing is read or uploaded. No defaultValue: a file input takes none.
        <input
          {...common}
          type="file"
          accept={field.accept}
          multiple={(field.max ?? 1) > 1}
          onChange={(event) => {
            const input = event.currentTarget;
            const most = field.max ?? 1;
            input.setCustomValidity(most > 1 && (input.files?.length ?? 0) > most ? `Choose up to ${most} files.` : '');
          }}
          className={cn(FIELD, 'cursor-pointer file:mr-s file:cursor-pointer file:rounded-sm file:border-0 file:bg-surface-muted file:px-s file:py-2xs file:text-body-sm file:font-strong file:text-text-primary')}
        />
      ) : (
        <input {...common} defaultValue={defaultValue} type={field.type === 'datetime' ? 'datetime-local' : field.type} className={FIELD} />
      )}
      {field.hint && (
        <p id={`${id}-hint`} className="m-0 text-body-sm text-text-muted">
          {withLinks(field.hint)}
        </p>
      )}
    </div>
  );
}

/** A required checkbox group marks its first box invalid while none is ticked, so the browser's check stops there. */
function ChoiceGroup({ field, id }: { field: EnquiryField; id: string }) {
  const multiple = field.type === 'checkboxes';
  const [ticked, setTicked] = useState(0);
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (multiple) first.current?.setCustomValidity(field.required && ticked === 0 ? 'Choose at least one.' : '');
  }, [multiple, field.required, ticked]);

  return (
    <fieldset className={cn('m-0 grid content-start gap-2xs border-0 p-0', !field.half && 'sm:col-span-2')}>
      <legend className="mb-2xs p-0 text-body-sm font-strong text-text-primary">
        {field.label}
        <Mark required={field.required} />
      </legend>
      <div className="flex flex-wrap gap-x-l gap-y-2xs">
        {(field.options ?? []).map((option, i) => (
          <label
            key={option}
            htmlFor={`${id}-${i}`}
            className="flex min-h-[var(--tap-min)] cursor-pointer items-center gap-s text-body text-text-secondary"
          >
            <input
              ref={i === 0 ? first : undefined}
              id={`${id}-${i}`}
              name={field.name}
              value={option}
              type={multiple ? 'checkbox' : 'radio'}
              required={!multiple && field.required}
              onChange={multiple ? (e) => setTicked((n) => n + (e.currentTarget.checked ? 1 : -1)) : undefined}
              className="size-5 shrink-0 cursor-pointer accent-action-primary"
            />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
