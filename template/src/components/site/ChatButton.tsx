'use client';

import { SendHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { BUTTON } from '@/components/site/buttons';
import { Icon } from '@/components/site/icons';
import type { Business } from '@/lib/business';
import { sendEvent } from '@/lib/measure';
import { cn } from '@/lib/utils';

/**
 * The original site's chat, kept where it was: a button in the bottom corner with the original's words
 * (`business.chat.label`) that opens a chat window with the original's greeting. A visitor can write and press send,
 * but until the site goes live nothing is sent: the message is marked "Not sent" and a note offers the phone and
 * email, as a form's submit does. Going live connects the business's own chat service (not built yet). Above the
 * phone's call bar on a phone; in the corner on a wide screen.
 */
/** Only what the chat window shows: the whole business would be copied into every page's data. */
export type ChatBusiness = Pick<Business, 'chat' | 'name' | 'phone' | 'phoneHref' | 'email'>;

export function ChatButton({ business }: { business: ChatBusiness }) {
  const chat = business.chat;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [sent, setSent] = useState<string[]>([]);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    box.current?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [open]);

  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [sent]);

  if (!chat) return null;
  const label = chat.label ?? 'Chat with us';
  const name = business.name.replace(/\.$/, '');
  const send = (event?: FormEvent) => {
    event?.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setSent((before) => [...before, text]);
    setDraft('');
  };

  return (
    <div data-area="chat" className="fixed right-m bottom-24 z-40 grid justify-items-end gap-s lg:bottom-m">
      {open && (
        <div
          id="chat-window"
          role="dialog"
          aria-labelledby="chat-title"
          className="grid h-[min(34rem,calc(100dvh-9rem))] w-96 max-w-[calc(100vw-2rem)] grid-rows-[auto_1fr_auto] overflow-hidden rounded-lg border border-border-default bg-surface-page text-text-primary shadow-l"
        >
          <div className="flex items-center justify-between gap-s bg-action-primary px-m py-s text-text-on-brand">
            <p id="chat-title" className="m-0 font-semibold">{name}</p>
            <button
              type="button"
              aria-label="Close chat"
              onClick={() => {
                setOpen(false);
                button.current?.focus();
              }}
              className="rounded-full p-xs hover:brightness-110"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid content-start gap-s overflow-y-auto p-m text-body-sm" aria-live="polite">
            {chat.greeting && (
              <p className="m-0 max-w-[85%] rounded-lg rounded-bl-none bg-surface-muted px-m py-s whitespace-pre-line">{chat.greeting}</p>
            )}
            {sent.map((text, index) => (
              <div key={index} className="grid justify-items-end gap-xs">
                <p className="m-0 max-w-[85%] rounded-lg rounded-br-none bg-action-primary px-m py-s whitespace-pre-line text-text-on-brand">{text}</p>
                <p className="m-0 text-caption text-text-secondary">Not sent</p>
              </div>
            ))}
            {sent.length > 0 && (
              <p className="m-0 rounded-lg border border-border-default px-m py-s">
                Chat can&rsquo;t send messages yet, so {name} has not received this. Call{' '}
                <a href={business.phoneHref} className="font-semibold text-text-action underline">{business.phone}</a>
                {business.email && (
                  <>
                    {' '}or email{' '}
                    <a href={`mailto:${business.email}`} className="font-semibold break-words text-text-action underline">{business.email}</a>
                  </>
                )}
                .
              </p>
            )}
            <div ref={end} />
          </div>

          <form onSubmit={send} className="flex items-end gap-s border-t border-border-default p-s">
            <label htmlFor="chat-message" className="sr-only">Message</label>
            <textarea
              ref={box}
              id="chat-message"
              rows={2}
              value={draft}
              placeholder="Write a message"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) send(event);
              }}
              className="min-w-0 flex-1 resize-none rounded-md border border-border-default bg-surface-page px-s py-xs text-body-sm text-text-primary"
            />
            <button type="submit" aria-label="Send" disabled={!draft.trim()} className={cn(BUTTON.primary, 'px-s disabled:opacity-50')}>
              <SendHorizontal className="size-4 shrink-0" aria-hidden="true" />
            </button>
          </form>
        </div>
      )}
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={open ? 'chat-window' : undefined}
        onClick={() => {
          if (!open) sendEvent('chat_open', { area: 'chat' });
          setOpen(!open);
        }}
        className={cn(BUTTON.primary, 'shadow-l')}
      >
        <Icon.chat className="size-4 shrink-0" aria-hidden="true" />
        {label}
      </button>
    </div>
  );
}
