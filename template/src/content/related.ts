import type { RelatedSettings } from '@/lib/site-content';

/**
 * The related block at the foot of each page: each page's own nearest pages, in order. None on home or the services
 * page (their cards do the job) or the contact page: a block that repeats the cards above it shows each photo twice.
 */
export const related: RelatedSettings = {
  topics: {
    '/services/': 'every plumbing service',
    '/services/hot-water-systems/': 'hot water systems',
    '/services/blocked-drains/': 'blocked drains',
    '/services/gas-fitting/': 'gas fitting',
    '/about/': 'the team',
  },
  by: {
    '/services/hot-water-systems/': ['/services/gas-fitting/', '/services/blocked-drains/', '/about/'],
    '/services/blocked-drains/': ['/services/hot-water-systems/', '/services/gas-fitting/', '/about/'],
    '/services/gas-fitting/': ['/services/hot-water-systems/', '/services/blocked-drains/', '/about/'],
    '/about/': ['/services/hot-water-systems/', '/services/blocked-drains/', '/services/gas-fitting/'],
  },
};
