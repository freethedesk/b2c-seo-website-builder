import type { RelatedSettings } from '@/lib/site-content';

/**
 * The related block at the foot of each page interlinks the site: four of its other pages, the money page (hot water
 * systems) first, then the most relevant. None on home, the services page (their cards do the job), contact or the tips page
 * (its cards list every article).
 */
export const related: RelatedSettings = {
  topics: {
    '/services/': 'every plumbing service',
    '/services/hot-water-systems/': 'hot water systems',
    '/services/blocked-drains/': 'blocked drains',
    '/services/gas-fitting/': 'gas fitting',
    '/about/': 'the team',
    '/tips/': 'plumbing tips',
  },
  by: {
    '/services/hot-water-systems/': ['/services/gas-fitting/', '/services/blocked-drains/', '/services/', '/about/'],
    '/services/blocked-drains/': ['/services/hot-water-systems/', '/services/gas-fitting/', '/services/', '/about/'],
    '/services/gas-fitting/': ['/services/hot-water-systems/', '/services/blocked-drains/', '/services/', '/about/'],
    '/about/': ['/services/hot-water-systems/', '/services/blocked-drains/', '/services/gas-fitting/', '/services/'],
    '/tips/signs-your-hot-water-system-is-failing/': ['/services/hot-water-systems/', '/services/gas-fitting/', '/services/blocked-drains/', '/tips/'],
  },
};
