'use client';

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';

import { Button, buttonVariants } from '@/components/common/button';
import { Checkbox } from '@/components/common/checkbox';
import { FormErrorSummary, useErrorSummary } from '@/components/common/form-error-summary';
import { Input, Textarea } from '@/components/common/input';
import { Label, RequiredMark } from '@/components/common/label';
import { Select } from '@/components/common/select';
import { Icon } from '@/components/site/icons';
import { linksPage, PrivacyLine } from '@/components/site/PrivacyLine';
import type { EnquiryField, EnquiryFormSettings } from '@/lib/business';
import { answerProblems, formProblems } from '@/lib/formErrors';
import { ELAPSED_FIELD, fieldMax, PAGE_FIELD, TRAP_FIELD, TURNSTILE_FIELD, TURNSTILE_SCRIPT } from '@/lib/forms';
import { sendEvent } from '@/lib/measure';
import { siteHref } from '@/lib/paths';
import { cn } from '@/lib/utils';

/**
 * The live site's enquiry form, field for field. In a preview it sends nothing: no action, no fetch; the button stays
 * disabled until hydrated, so an early submit can't fall back to a GET. Live, with `send`, it posts with the spam
 * checks' fields, and with `turnstile` loads Cloudflare's check that a person is sending.
 *
 * The form checks itself before anything is sent, with the worker's own rules (`fieldProblem`, lib/forms.ts): a
 * failed submit lists every problem in a box at the top, each a link to its field, with a line under each field too.
 * The worker's refusal (a field, the rate limit, Turnstile) shows the same way. Whatever was typed stays.
 */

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
  // Each failed send spends the Turnstile token, so the widget runs again.
  const [tries, setTries] = useState(0);
  const challenge = send ? turnstile : undefined;
  const note = useRef<HTMLDivElement>(null);
  const opened = useRef(0);
  const order = useMemo(() => form.fields.map((field) => ({ name: field.name, target: controlId(id, field) })), [form.fields, id]);
  const problems = useErrorSummary(order);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    opened.current = Date.now();
  }, []);

  useEffect(() => {
    if (sent) note.current?.focus();
  }, [sent]);

  /** A refusal for the whole form, not one field: the summary says so and offers the phone. */
  function refuse(message: string) {
    setFailed(true);
    problems.report({}, message);
  }

  async function post(target: HTMLFormElement, to: string) {
    const data = new FormData(target);
    data.set(ELAPSED_FIELD, String(Date.now() - opened.current));
    data.set(PAGE_FIELD, window.location.pathname);
    if (challenge && !data.get(TURNSTILE_FIELD)) {
      refuse("Wait for the check that you're a person to finish, then send it again.");
      return;
    }
    setSending(true);
    try {
      const response = await fetch(to, { method: 'POST', body: data, headers: { accept: 'application/json' } });
      const answer = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string; field?: string };
      if (response.ok && answer.ok) {
        sendEvent('generate_lead', { lead_source: 'enquiry form' });
        setSent(true);
      } else {
        const { fields, form: whole } = answerProblems(answer, order.map((o) => o.name), 'The message could not be sent.');
        setFailed(Boolean(whole));
        problems.report(fields, whole);
        setTries((n) => n + 1);
      }
    } catch {
      refuse('The message could not be sent: the connection failed.');
      setTries((n) => n + 1);
    } finally {
      setSending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = formProblems(form.fields, new FormData(event.currentTarget));
    setFailed(false);
    if (Object.keys(found).length) return problems.report(found);
    problems.clear();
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
          <a href={phoneHref} className={buttonVariants({ variant: 'primary' })}>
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
    // noValidate: the form's own check names every problem at once, where the browser's stops at the first.
    <form
      onSubmit={submit}
      onChange={(event) => problems.clearField((event.target as EventTarget & { name: string }).name)}
      noValidate
      aria-busy={sending || undefined}
      className="grid gap-m sm:grid-cols-2"
    >
      <FormErrorSummary
        errors={problems.items}
        heading={failed ? 'The message was not sent' : undefined}
        action={failed && <Reach phone={phone} phoneHref={phoneHref} email={email} />}
        className="sm:col-span-2"
      />
      {send && <Trap />}
      {anyRequired && (
        <p className="m-0 text-body-sm text-text-muted sm:col-span-2">
          <span aria-hidden="true">* </span>Required
        </p>
      )}
      {form.fields.map((field) => (
        <Field key={field.name} field={field} id={`${id}-${field.name}`} defaultValue={defaultValues[field.name]} error={problems.fields[field.name]} />
      ))}
      {challenge && <Challenge siteKey={challenge} tries={tries} />}
      <div className="sm:col-span-2">
        <Button type="submit" disabled={!hydrated || sending} className="cursor-pointer disabled:cursor-wait disabled:opacity-55">
          {form.submitLabel}
        </Button>
      </div>
      {!linked && <PrivacyLine href={privacy} className="sm:col-span-2" />}
    </form>
  );
}

/** The way round a send that failed. */
function Reach({ phone, phoneHref, email }: { phone: string; phoneHref: string; email?: string }) {
  const link = 'font-strong text-text-danger underline underline-offset-2';
  return (
    <p className="m-0">
      Call{' '}
      <a href={phoneHref} className={link}>
        {phone}
      </a>
      {email && (
        <>
          {' '}or email{' '}
          <a href={`mailto:${email}`} className={cn(link, '[overflow-wrap:anywhere]')}>
            {email}
          </a>
        </>
      )}
      , or try again.
    </p>
  );
}

/** The control a summary line moves to: a group's first choice, else the field itself. */
function controlId(formId: string, field: EnquiryField) {
  return field.type === 'radio' || field.type === 'checkboxes' ? `${formId}-${field.name}-0` : `${formId}-${field.name}`;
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

/** The field's own line under it, which `aria-describedby` reads with the field. */
function Problem({ id, children }: { id: string; children?: string }) {
  return children ? (
    <p id={id} className="m-0 text-body-sm font-strong text-text-danger">
      {children}
    </p>
  ) : null;
}

/** The ids `aria-describedby` names: the hint, then the problem. */
const describedBy = (id: string, hint?: string, error?: string) => [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;

function Field({ field, id, defaultValue, error }: { field: EnquiryField; id: string; defaultValue?: string; error?: string }) {
  if (field.type === 'radio' || field.type === 'checkboxes') return <ChoiceGroup field={field} id={id} error={error} />;
  if (field.type === 'checkbox') {
    return (
      <div data-field className="grid gap-2xs sm:col-span-2">
        <label htmlFor={id} className="flex min-h-[var(--tap-min)] cursor-pointer items-start gap-s text-body-sm text-text-secondary">
          <Checkbox
            id={id}
            name={field.name}
            required={field.required}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(id, field.hint, error)}
            className="mt-3xs"
          />
          <span>
            {withLinks(field.label)}
            {field.required && <RequiredMark />}
            {field.hint && (
              <span id={`${id}-hint`} className="mt-3xs block text-text-muted">
                {withLinks(field.hint)}
              </span>
            )}
          </span>
        </label>
        <Problem id={`${id}-error`}>{error}</Problem>
      </div>
    );
  }
  const common = {
    id,
    name: field.name,
    required: field.required,
    autoComplete: field.autoComplete,
    placeholder: field.placeholder,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy(id, field.hint, error),
  };
  return (
    <div data-field className={cn('grid content-start gap-2xs', !field.half && 'sm:col-span-2')}>
      <Label htmlFor={id} required={field.required}>
        {field.label}
      </Label>
      {field.type === 'textarea' ? (
        <Textarea {...common} defaultValue={defaultValue} rows={5} maxLength={fieldMax(field)} />
      ) : field.type === 'select' ? (
        // A blank first choice, so nothing is picked for the visitor and a required select can be left unanswered.
        <Select {...common} defaultValue={defaultValue && field.options?.includes(defaultValue) ? defaultValue : ''}>
          <option value="">Choose one</option>
          {(field.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
      ) : field.type === 'file' ? (
        // A native file picker (plans, photos); a preview reads and uploads nothing. No defaultValue: a file input takes none.
        <Input
          {...common}
          type="file"
          accept={field.accept}
          multiple={(field.max ?? 1) > 1}
          className="cursor-pointer file:mr-s file:cursor-pointer file:rounded-sm file:border-0 file:bg-surface-muted file:px-s file:py-2xs file:text-body-sm file:font-strong file:text-text-primary"
        />
      ) : (
        <Input
          {...common}
          defaultValue={defaultValue}
          type={field.type === 'datetime' ? 'datetime-local' : field.type}
          maxLength={['text', 'email', 'tel'].includes(field.type) ? fieldMax(field) : undefined}
        />
      )}
      {field.hint && (
        <p id={`${id}-hint`} className="m-0 text-body-sm text-text-muted">
          {withLinks(field.hint)}
        </p>
      )}
      <Problem id={`${id}-error`}>{error}</Problem>
    </div>
  );
}

/** Radios, or checkboxes where several may be ticked: the legend names the group, each box its choice. */
function ChoiceGroup({ field, id, error }: { field: EnquiryField; id: string; error?: string }) {
  const multiple = field.type === 'checkboxes';
  return (
    <fieldset data-field className={cn('m-0 grid content-start gap-2xs border-0 p-0', !field.half && 'sm:col-span-2')}>
      <legend className="mb-2xs p-0 text-body-sm font-strong text-text-primary">
        {field.label}
        {field.required && <RequiredMark />}
      </legend>
      <div className="flex flex-wrap gap-x-l gap-y-2xs">
        {(field.options ?? []).map((option, i) => (
          <label
            key={option}
            htmlFor={`${id}-${i}`}
            className="flex min-h-[var(--tap-min)] cursor-pointer items-center gap-s text-body text-text-secondary"
          >
            <Checkbox
              id={`${id}-${i}`}
              name={field.name}
              value={option}
              type={multiple ? 'checkbox' : 'radio'}
              required={!multiple && field.required}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
            />
            {option}
          </label>
        ))}
      </div>
      <Problem id={`${id}-error`}>{error}</Problem>
    </fieldset>
  );
}
