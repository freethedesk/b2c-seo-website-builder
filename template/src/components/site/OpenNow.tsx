'use client';

import { useSyncExternalStore } from 'react';

import type { DayCode, OpeningHours } from '@/lib/business';

const ORDER: DayCode[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function minutes(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function clockLabel(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'pm' : 'am';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return m ? `${hour}:${String(m).padStart(2, '0')}${suffix}` : `${hour}${suffix}`;
}

/** Open now, or when it next opens, in the business's own time zone, worked out in the visitor's browser. */
export function describeOpening(hours: OpeningHours[], timeZone: string, now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-AU', { timeZone, weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const today = parts.weekday as DayCode;
  const nowMinutes = (Number(parts.hour) % 24) * 60 + Number(parts.minute);
  const slotFor = (day: DayCode) => hours.find((h) => h.dayCodes.includes(day) && h.opens && h.closes);
  // A day open by appointment only (no set times) is never called closed; with no `appointment` row this never matches.
  const byAppointment = (day: DayCode) => hours.some((h) => h.appointment && h.dayCodes.includes(day));

  const todays = slotFor(today);
  if (todays && nowMinutes >= minutes(todays.opens!) && nowMinutes < minutes(todays.closes!)) {
    return { open: true, today, text: `Open now · until ${clockLabel(todays.closes!)} today` };
  }
  if (todays && nowMinutes < minutes(todays.opens!)) {
    return { open: false, today, text: `Opens ${clockLabel(todays.opens!)} today` };
  }
  if (!todays && byAppointment(today)) {
    return { open: false, appointment: true, today, text: 'By appointment today' };
  }
  for (let ahead = 1; ahead <= 7; ahead += 1) {
    const day = ORDER[(ORDER.indexOf(today) + ahead) % 7];
    const slot = slotFor(day);
    const when = ahead === 1 ? 'tomorrow' : day;
    if (slot) {
      return { open: false, today, text: `Closed now · opens ${when} ${clockLabel(slot.opens!)}` };
    }
    if (byAppointment(day)) {
      return { open: false, today, text: `Closed now · by appointment ${when}` };
    }
  }
  return { open: false, today, text: 'Closed now' };
}

/** The minute, ticking: the server has no clock to read, so it renders the fallback and the browser fills it in. */
function subscribeMinute(onChange: () => void) {
  const id = window.setInterval(onChange, 30_000);
  return () => window.clearInterval(id);
}
const currentMinute = () => Math.floor(Date.now() / 60_000);
const noMinute = () => null;

/** Open now, or when it next opens, kept current while the page is open. A business that publishes no hours gets the
 * fallback and never a "Closed now" worked out from nothing. */
export function OpenNow({
  hours,
  timeZone,
  fallback,
  onDark = false,
}: {
  hours: OpeningHours[];
  timeZone: string;
  fallback: string;
  onDark?: boolean;
}) {
  const minute = useSyncExternalStore(subscribeMinute, currentMinute, noMinute);
  const state = minute === null || hours.length === 0 ? null : describeOpening(hours, timeZone, new Date(minute * 60_000));
  return (
    <span
      className={
        state && !('appointment' in state)
          ? state.open
            ? onDark ? 'text-text-success-on-dark' : 'text-text-success'
            : onDark ? 'text-text-warning-on-dark' : 'text-text-warning'
          : undefined
      }
    >
      {state?.text ?? fallback}
    </span>
  );
}
