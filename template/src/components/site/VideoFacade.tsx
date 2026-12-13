'use client';

import Image from 'next/image';
import { useState } from 'react';

import type { Picture } from '@/lib/site-helpers';
import { cn } from '@/lib/utils';
import { THUMB_ORIGIN, YOUTUBE_ORIGIN } from '@/lib/video';

/**
 * A YouTube video that loads only when played: until then a play button over the business's photo, or over the
 * video's own still, and the page loads no player.
 */
/* eslint-disable no-restricted-syntax -- YouTube's own button colours, the same on every site, not the site's tokens */
const YT_DARK = '#212121';
const YT_RED = '#f00';
const YT_WHITE = '#fff';
/* eslint-enable no-restricted-syntax */

/** YouTube's play button's rounded rectangle, 68 by 48. */
const YT_BUTTON =
  'M66.52,7.74c-0.78-2.93-2.49-5.41-5.42-6.19C55.79,.13,34,0,34,0S12.21,.13,6.9,1.55C3.97,2.33,2.27,4.81,1.48,7.74C0.06,13.05,0,24,0,24s0.06,10.95,1.48,16.26c0.78,2.93,2.49,5.41,5.42,6.19C12.21,47.87,34,48,34,48s21.79-0.13,27.1-1.55c2.93-0.78,4.64-3.26,5.42-6.19C67.94,34.95,68,24,68,24S67.94,13.05,66.52,7.74z';

export function VideoFacade({ id, title, poster, portrait = false }: { id: string; title: string; poster?: Picture; portrait?: boolean }) {
  const [playing, setPlaying] = useState(false);
  const frame = cn('relative w-full overflow-hidden rounded-lg bg-surface-dark shadow-m', portrait ? 'mx-auto aspect-[9/16] max-w-[22rem]' : 'aspect-video');

  if (playing) {
    return (
      <div className={frame}>
        <iframe
          className="absolute inset-0 size-full border-0"
          src={`${YOUTUBE_ORIGIN}/embed/${id}?autoplay=1&rel=0&playsinline=1`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setPlaying(true)}
      aria-label={`Play video: ${title}`}
      className={cn(frame, 'group block cursor-pointer focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-border-focus')}
    >
      {poster ? (
        <Image
          src={poster.src}
          alt=""
          width={poster.width}
          height={poster.height}
          sizes="(min-width: 768px) 50vw, 100vw"
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- YouTube's still, from its own host: next/image would copy nothing
        <img src={`${THUMB_ORIGIN}/vi/${id}/hqdefault.jpg`} alt="" width={480} height={360} loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
      )}
      {/* YouTube's own play button, as lite-youtube-embed draws it: dark until hovered or focused, then red. */}
      <svg viewBox="0 0 68 48" width="68" height="48" aria-hidden="true" className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
        <path d={YT_BUTTON} fill={YT_DARK} fillOpacity="0.8" />
        <path d={YT_BUTTON} fill={YT_RED} className="opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
        <path d="M 45,24 27,14 27,34" fill={YT_WHITE} />
      </svg>
      <span className="absolute inset-x-0 bottom-0 bg-surface-dark/80 px-m py-s text-left text-body-sm font-strong text-text-on-dark">{title}</span>
    </button>
  );
}
