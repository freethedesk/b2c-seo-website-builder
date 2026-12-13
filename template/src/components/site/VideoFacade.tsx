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
      aria-label={`Play the video: ${title}`}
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
      <span className="absolute inset-0 flex items-center justify-center bg-surface-dark/25">
        <span className="flex size-16 items-center justify-center rounded-circle bg-action-primary text-text-on-brand shadow-l transition-transform group-hover:scale-110">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="ml-3xs size-7 fill-current">
            <path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14Z" />
          </svg>
        </span>
      </span>
      <span className="absolute inset-x-0 bottom-0 bg-surface-dark/80 px-m py-s text-left text-body-sm font-strong text-text-on-dark">{title}</span>
    </button>
  );
}
