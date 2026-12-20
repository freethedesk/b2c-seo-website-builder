/**
 * A made-up business for the profile audit's tests: Harbourline Plumbing, its site, its Google profile and what the
 * profile step would write. Each test copies it and changes what it tests.
 */
export function fixture() {
  return {
    site: {
      site: 'https://www.harbourline.example/',
      servedAt: 'https://www.harbourline.example/',
      pages: [{ url: 'https://www.harbourline.example/' }, { url: 'https://www.harbourline.example/contact/' }],
      summary: {
        phones: [{ phone: '0412345678', pages: ['https://www.harbourline.example/'] }],
        addresses: [{ address: '12 Wharf St, Fremantle WA 6160', pages: ['https://www.harbourline.example/contact/'] }],
        names: ['Harbourline Plumbing'],
        socials: ['https://www.facebook.com/harbourlineplumbing'],
        placeIds: [],
        maps: [],
        hours: ['Mon - Fri 7am - 5pm'],
        areas: ['We service Fremantle and surrounds'],
        reviewClaims: [],
        asks: { reward: [], gate: [], links: [] },
        hiddenOrComments: [],
      },
    },
    profile: {
      url: 'https://www.google.com/maps/place/Harbourline+Plumbing/data=!4m2!3m1!1s0x1:0x2',
      kind: 'storefront',
      clinic: false,
      appointment_only: false,
      street_view: { looked: true, sign: true },
      place: {
        name: 'Harbourline Plumbing',
        categories: ['Plumber', 'Gas installation service'],
        address: '12 Wharf St, Fremantle WA 6160',
        phone: '0412 345 678',
        website: 'https://www.harbourline.example/?utm_source=google&utm_medium=organic&utm_campaign=gbp',
        rating: 4.8,
        count: 60,
        pin: [-32.05, 115.75],
        ftid: '0x1:0x2',
        kg: '/g/1abc',
        booking: null,
        description: 'Harbourline Plumbing fixes leaks, blocked drains and hot water systems in Fremantle and nearby suburbs.',
        hours: ['Monday: 7 am–5 pm', 'Tuesday: 7 am–5 pm'],
        attributes: [{ group: 'Service options', items: ['Onsite services'] }],
        services: [{ type: 'Plumber', services: ['Drain cleaning', 'Hot water system repair'] }],
        signed_in: false,
        flags: { claim_link: false, you_manage: false, temporarily_closed: false, permanently_closed: false, hours_might_differ: false, fake_reviews_notice: false, reviews_paused: false, opened: null, open_24_hours: false },
      },
      panel: { service_areas: [Array.from({ length: 20 }, (_, n) => `Example Suburb ${n + 1}`).join(', ')], profiles: [{ label: 'Facebook', url: 'https://www.facebook.com/harbourlineplumbing', utm: false }], appointment_links: [], own_this_business: false, you_manage: false, description: null },
    },
    listings: {
      searches: [{ query: '0412345678' }, { query: 'Harbourline Plumbing' }],
      listings: [{ name: 'Harbourline Plumbing', ftid: '0x1:0x2', relation: 'main', count: 60 }],
    },
    rivals: {
      services: [
        { service: 'plumber', rivals: [{ name: 'Quayside Plumbing', ftid: '0x3:0x4', categories: ['Plumber'], count: 80, pin: [-32.0, 115.8] }, { name: 'Tidewater Plumbers', ftid: '0x5:0x6', categories: ['Plumber', 'Drainage service'], count: 100, pin: [-32.1, 115.8] }, { name: 'Anchor Pipes', ftid: '0x7:0x8', categories: ['Plumber'], count: 40, pin: [-32.02, 115.76] }] },
        { service: 'hot water repairs', rivals: [{ name: 'Warmflow Hot Water', ftid: '0x9:0xa', categories: ['Water heater installation service', 'Plumber'], count: 30, pin: [-32.03, 115.77] }] },
      ],
      newest: [{ name: 'Quayside Plumbing', in_90_days_of_10: 4 }, { name: 'Tidewater Plumbers', in_90_days_of_10: 3 }],
    },
    reviews: {
      read: { parsed: 60, loaded: 60, stars: { 5: 55, 4: 3, 2: 2 }, replied: 20, low: 2, low_replied: 2, low_past_year_unanswered: 0, newest_days: 7, in_90_days: 6, identical_replies: [], reply_slips: [], reward_mentions: [], positive_with_text: 40, names_repeated: [['Sam', 4]], words_repeated: [['drain', 6]] },
      low: [
        { i: 4, name: 'R. Example', stars: 2, age: '3 months ago', days: 90, text: 'Late to the job.', reply: { age: '3 months ago', days: 90, text: 'Sorry we ran late, Rob. Our van broke down that morning. Please call us on 0412 345 678.' } },
        { i: 30, name: 'J. Example', stars: 1, age: '2 years ago', days: 730, text: 'Never turned up.', reply: null },
      ],
    },
    photos: { by_owner: 24, owner_newest_days: 40, logo_only: false, outside: 3, inside: 3, work: 8, team: 3, ai_or_filtered: [] },
    links: { website: { ok: true, status: 200, servedAt: 'https://www.harbourline.example/' }, booking: null },
  };
}

/** The fixture's profile made unclaimed: the claim link shows, and nothing only a manager can add. */
export function unclaimed(input) {
  input.profile.place.flags.claim_link = true;
  input.profile.place.description = null;
  input.profile.place.services = [];
  input.profile.place.booking = null;
  input.reviews.read.replied = 0;
  return input;
}
