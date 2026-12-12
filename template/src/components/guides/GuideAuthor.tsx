import Image from 'next/image';

import type { GuideAuthor } from '@/lib/guide';
import { cn } from '@/lib/utils';

/**
 * Who wrote an article: the byline in its hero and the box at its end. The name is the one the Article markup's
 * `author` carries (lib/author.ts). A person with no photo, or the business, shows the initial on a disc, as a Google
 * profile without a picture does; the role and the bio show where the business gives them.
 */

/** `data-author`: the one face shown twice on purpose, by the byline and in the box, which check:photos lets pass. */
function Avatar({ author, size }: { author: GuideAuthor; size: 'sm' | 'md' }) {
  const px = size === 'sm' ? 44 : 64;
  if (author.photo) {
    return (
      <Image
        src={author.photo}
        alt=""
        width={px}
        height={px}
        data-author=""
        className={cn('shrink-0 rounded-circle object-cover', size === 'sm' ? 'size-[44px]' : 'size-[64px]')}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-circle bg-action-primary font-heavy text-text-on-brand',
        size === 'sm' ? 'size-[44px] text-lead' : 'size-[64px] text-title-sm',
      )}
    >
      {author.name.charAt(0)}
    </span>
  );
}

/** The byline in the article's hero. */
export function GuideByline({ author }: { author: GuideAuthor }) {
  return (
    <div className="mt-xl">
      <p className="m-0 text-label font-heavy tracking-label text-text-subtle uppercase">Written by</p>
      <div className="mt-s flex items-center gap-s">
        <Avatar author={author} size="sm" />
        <div>
          <p className="m-0 text-body font-strong text-text-primary">{author.name}</p>
          {author.role && <p className="m-0 text-body-sm text-text-muted">{author.role}</p>}
        </div>
      </div>
    </div>
  );
}

/** Who wrote it, at the end of the article. */
export function GuideAuthorBio({ author }: { author: GuideAuthor }) {
  return (
    <aside aria-label="About the author" className="mt-2xl flex flex-col gap-l rounded-md bg-surface-tint p-l sm:flex-row sm:p-xl">
      <Avatar author={author} size="md" />
      <div>
        <p className="m-0 text-label font-heavy tracking-label text-text-subtle uppercase">Written by</p>
        <p className="m-0 mt-2xs text-lead font-strong text-text-primary">{author.name}</p>
        {author.role && <p className="m-0 text-body-sm text-text-action">{author.role}</p>}
        {author.bio && <p className="m-0 mt-s text-body leading-relaxed text-text-secondary">{author.bio}</p>}
      </div>
    </aside>
  );
}
