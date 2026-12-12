import type { ReactNode } from 'react';

import { EnquiryForm } from '@/components/site/EnquiryForm';
import { Icon } from '@/components/site/icons';
import { ButtonRow, HEADING_FACE, type ButtonLink } from '@/components/site/sections';
import { bookingAction, bookingLink, phoneLines, type Business } from '@/lib/business';
import { enquiryEndpoint, turnstileSiteKey } from '@/lib/forms';
import { cn } from '@/lib/utils';

/**
 * Closes every service page and sits on the contact page, so a redesign is never less functional than the live site.
 * Nothing without `enquiryForm`. On a phone the dark panel runs wall to wall so the form's fields get the width.
 */
export function EnquiryBand({
  business,
  title,
  text,
  booking = true,
  pageAction,
  defaultValues,
  id = 'enquiry',
  heading = true,
  note,
  badges,
}: {
  business: Business;
  title: string;
  text: string;
  id?: string;
  /** False: the invitation as a label, not an h2: the same heading on nearly every page blurs each page's subject. */
  heading?: boolean;
  note?: string;
  /** False where the page already leads with the booking system (a contact page that embeds it). */
  booking?: boolean;
  /** The page's own main action (a shop's "Shop online"): first and filled, with the booking button outlined after it. */
  pageAction?: ButtonLink;
  /** By field name, where the page knows them ({ topic: 'Karaoke' }). */
  defaultValues?: Record<string, string>;
  badges?: ReactNode;
}) {
  if (!business.enquiryForm) return null;
  const link = bookingLink(business);
  const action = bookingAction(business);
  const book = booking && link?.external && !action.callFirst && link.href !== pageAction?.href ? link : undefined;
  const buttons: ButtonLink[] = [
    ...(pageAction ? [{ ...pageAction, kind: 'onDarkPrimary' as const }] : []),
    ...(book ? [{ href: book.href, label: action.label, icon: action.icon, kind: pageAction ? ('onDark' as const) : ('onDarkPrimary' as const) }] : []),
  ];
  const Title = heading ? 'h2' : 'p';
  return (
    <section id={id} data-area="enquiry" className="bg-surface-page py-section">
      <div className="site-shell">
        <div className="grid items-start gap-xl rounded-lg bg-surface-dark p-l max-sm:-mx-(--gutter) max-sm:rounded-none max-sm:px-(--gutter) sm:p-xl lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-2xl lg:p-2xl">
          <div className="lg:pt-s">
            <Title className={cn('mt-0 mb-s text-title leading-tight font-heavy tracking-(--site-heading-tracking) text-text-on-dark', !heading && HEADING_FACE)}>
              {title}
            </Title>
            <p className="mt-0 mb-l text-lead text-text-on-dark-muted">{text}</p>
            {buttons.length > 0 && (
              <div className="mb-l">
                <ButtonRow buttons={buttons} />
              </div>
            )}
            <Alternatives business={business} />
            {badges && <div className="mt-xl">{badges}</div>}
          </div>
          <div className="rounded-lg bg-surface-page p-m shadow-m sm:p-xl">
            <EnquiryForm
              form={business.enquiryForm}
              businessName={business.name}
              phone={business.phone}
              phoneHref={business.phoneHref}
              privacy={business.privacy}
              email={business.email}
              send={enquiryEndpoint(business)}
              turnstile={turnstileSiteKey(business)}
              defaultValues={defaultValues}
            />
            {note && <p className="mt-m mb-0 text-body-sm text-text-muted">{note}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Lowers the first letter, unless it starts an acronym. */
export function asTopic(title: string): string {
  return /^[A-Z][a-z]/.test(title) ? title[0].toLowerCase() + title.slice(1) : title;
}

export function EnquiryCard({
  business,
  title,
  id = 'enquiry',
  heading = true,
  note,
  defaultValues,
}: {
  business: Business;
  title: string;
  id?: string;
  /** False: the title as a label over the form, where the form's own h2 sits above the card. */
  heading?: boolean;
  note?: string;
  defaultValues?: Record<string, string>;
}) {
  if (!business.enquiryForm) return null;
  return (
    <div id={id} className="rounded-lg border border-border-default bg-surface-page p-m shadow-m sm:p-xl">
      {heading ? (
        <h2 className="mt-0 mb-m text-title-sm font-heavy tracking-(--site-heading-tracking) text-text-primary">{title}</h2>
      ) : (
        <p className={cn('mt-0 mb-l text-title-sm leading-tight font-heavy tracking-(--site-heading-tracking) text-text-primary', HEADING_FACE)}>{title}</p>
      )}
      <EnquiryForm
        form={business.enquiryForm}
        businessName={business.name}
        phone={business.phone}
        phoneHref={business.phoneHref}
        privacy={business.privacy}
        email={business.email}
        send={enquiryEndpoint(business)}
        turnstile={turnstileSiteKey(business)}
        defaultValues={defaultValues}
      />
      {note && <p className="mt-m mb-0 text-body-sm text-text-muted">{note}</p>}
    </div>
  );
}

/** The ways to ask that work in a preview too. */
function Alternatives({ business }: { business: Business }) {
  return (
    <ul className="m-0 grid list-none gap-s p-0 text-body">
      {/* A line with a `kind` (a call line and a text-only line) is worded by it: "Call ...", "Text ...". */}
      {phoneLines(business).map((line) => {
        const kind = 'kind' in line ? line.kind : undefined;
        const LineIcon = kind === 'text' ? Icon.text : Icon.phone;
        return (
          <li key={line.href} className="flex min-h-[var(--tap-min)] items-center gap-s">
            <LineIcon className="size-5 shrink-0 text-accent-on-dark" aria-hidden="true" />
            <a href={line.href} className="font-strong text-text-on-dark underline-offset-4 hover:underline">
              {kind === 'text' ? 'Text ' : kind === 'call' ? 'Call ' : `Call ${line.label ? `${line.label} ` : ''}`}
              {line.number}
            </a>
          </li>
        );
      })}
      {business.email && (
        <li className="flex min-h-[var(--tap-min)] items-center gap-s">
          <Icon.mail className="size-5 shrink-0 text-accent-on-dark" aria-hidden="true" />
          <a href={`mailto:${business.email}`} className="[overflow-wrap:anywhere] font-strong text-text-on-dark underline-offset-4 hover:underline">
            {/* A break after the @ before anywhere else, so a long address wraps whole on a phone. */}
            {business.email.split('@')[0]}@<wbr />
            {business.email.split('@')[1]}
          </a>
        </li>
      )}
    </ul>
  );
}
