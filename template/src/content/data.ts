import { defineSite, type SiteSettings } from '@/lib/site-content';

import { business } from './business';
import { related } from './related';

/** The site-wide parts: the menu, the info bar, the footer and the labels the page templates share. */
const settings: SiteSettings = {
  nav: [
    { label: 'Home', href: '/' },
    {
      label: 'Services',
      href: '/services/',
      items: [
        { label: 'Hot water systems', href: '/services/hot-water-systems/' },
        { label: 'Blocked drains', href: '/services/blocked-drains/' },
        { label: 'Gas fitting', href: '/services/gas-fitting/' },
        { label: 'All services', href: '/services/' },
      ],
    },
    { label: 'About', href: '/about/' },
    { label: 'Contact', href: '/contact/' },
  ],
  footer: {
    blurb: 'Example Plumbing & Gas is an example business, made up to show this template. Nothing on this site is a real offer.',
    columns: [
      {
        label: 'Company',
        links: [
          { href: '/', label: 'Home' },
          { href: '/about/', label: 'About' },
          { href: '/contact/', label: 'Contact' },
        ],
      },
      {
        label: 'Services',
        links: [
          { href: '/services/hot-water-systems/', label: 'Hot water systems' },
          { href: '/services/blocked-drains/', label: 'Blocked drains' },
          { href: '/services/gas-fitting/', label: 'Gas fitting' },
          { href: '/services/', label: 'All services' },
        ],
      },
    ],
    social: true,
  },
  schema: { areaServed: ['Perth'] },
  services: {
    // The trust line above every service heading, with the trade those headings do not name.
    kicker: 'Licensed plumbers and gas fitters',
    crumb: { name: 'Services', path: '/services/' },
    area: 'Perth',
  },
  panel: {
    title: 'Talk to a plumber',
    line: 'Tell us what is wrong and we will say what it is likely to take.',
  },
  enquiry: {
    title: 'Ask us about your plumbing job',
    text: 'Tell us what you need done and how to reach you.',
  },
};

export const site = defineSite({ business, settings, related });
