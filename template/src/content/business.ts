import type { Business } from '@/lib/business';

/**
 * EXAMPLE CONTENT. Example Plumbing & Gas is made up: the template ships with it so the library can be built,
 * checked and looked at. A redesign replaces everything under src/content/ and public/ with the real business's own
 * facts, each one taken from its live site.
 */
export const business: Business = {
  slug: 'example-plumbing',
  name: 'Example Plumbing & Gas',
  // example.com is reserved for examples: nothing here points at a real site.
  url: 'https://www.example.com/',
  // Numbers set aside for fiction, so they ring nobody.
  phone: '0491 570 156',
  phoneHref: 'tel:+61491570156',
  // Two numbers, labelled as the original's header shows them: both in the header on a desktop, a Call list on a phone.
  phones: [
    { label: 'Office', number: '(08) 5550 1234', href: 'tel:+61855501234', header: true },
    { label: 'Mobile', number: '0491 570 156', href: 'tel:+61491570156', header: true },
  ],
  email: 'hello@example.com',
  // Licence numbers as the original writes them, each with its own words for it. Made up: no such licence exists.
  licences: [
    { label: 'Plumbing contractor licence', number: 'PL 0000' },
    { label: 'Gas fitting licence', number: 'GF 000000' },
  ],
  // No booking system: the quote button goes to the contact page's form. Call first: a plumber is phoned.
  bookingUrl: '/contact/#enquiry',
  bookingAction: { label: 'Get a quote', icon: 'quote', callFirst: true, barLabel: 'Quote' },
  address: { street: '12 Example Street', suburb: 'Perth', state: 'WA', postcode: '6000' },
  // Two locations: the contact block lists both, and the markup has an entry for each. Perth takes the business's
  // own phone and hours.
  locations: [
    { name: 'Perth', address: { street: '12 Example Street', suburb: 'Perth', state: 'WA', postcode: '6000' }, mapLink: 'https://maps.google.com/?q=Perth+WA+6000' },
    {
      name: 'Fremantle',
      address: { street: '3 Example Lane', suburb: 'Fremantle', state: 'WA', postcode: '6160' },
      phone: '(08) 5550 1235',
      phoneHref: 'tel:+61855501235',
      hours: [
        { days: 'Monday to Friday', dayCodes: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], opens: '08:00', closes: '16:00', label: '8am – 4pm' },
        { days: 'Saturday and Sunday', dayCodes: ['Sat', 'Sun'], label: 'Closed' },
      ],
      mapLink: 'https://maps.google.com/?q=Fremantle+WA+6160',
    },
  ],
  mapEmbed: 'https://maps.google.com/maps?q=Perth%20WA%206000&t=m&z=13&output=embed&iwloc=near',
  mapLink: 'https://maps.google.com/?q=Perth+WA+6000',
  hours: [
    { days: 'Monday to Friday', dayCodes: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], opens: '07:00', closes: '17:00', label: '7am – 5pm' },
    { days: 'Saturday', dayCodes: ['Sat'], label: 'By appointment', appointment: true },
    { days: 'Sunday', dayCodes: ['Sun'], label: 'Closed' },
  ],
  timeZone: 'Australia/Perth',
  social: { facebook: 'https://www.example.com/facebook', instagram: 'https://www.example.com/instagram' },
  logo: { src: '/images/logo.png', width: 720, height: 160 },
  schemaType: 'Plumber',
  regulatedHealth: false,
  // Sample reviews, written for the example. A real site carries the business's own Google reviews, word for word.
  // `about` names the service page a review is plainly about; the first is about the business in general.
  reviews: {
    rating: 4.9,
    count: 48,
    url: 'https://www.example.com/reviews',
    fiveStar: [
      { author: 'Sample reviewer one', date: 'a week ago', text: 'Sample review. Arrived when they said they would, found the leak behind the laundry wall and had it fixed before lunch.' },
      { author: 'Sample reviewer two', date: 'a month ago', text: 'Sample review. Our hot water system failed on a Sunday night. A new one was in by Monday afternoon and the old one was taken away.', about: ['/services/hot-water-systems/'] },
      { author: 'Sample reviewer three', date: '2 months ago', text: 'Sample review. Cleared a blocked drain that two other plumbers had given up on, and showed us the camera footage of the cause.', about: ['/services/blocked-drains/'] },
      { author: 'Sample reviewer four', date: '3 months ago', text: 'Sample review. Moved the gas point for our new cooktop. Tidy work and the price matched the quote.', about: ['/services/gas-fitting/'] },
      { author: 'Sample reviewer five', date: '4 months ago', text: 'Sample review. Called in the morning about a leaking tap and it was fixed that afternoon. Explained what had worn out.' },
    ],
  },
  enquiryForm: {
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true, autoComplete: 'name', half: true },
      { name: 'phone', label: 'Phone', type: 'tel', required: true, autoComplete: 'tel', half: true },
      { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
      { name: 'job', label: 'Type of job', type: 'select', options: ['Hot water', 'Blocked drain', 'Gas fitting', 'Something else'] },
      { name: 'message', label: 'What do you need done?', type: 'textarea', required: true },
      // A tick box whose label links a page, with one line under it.
      { name: 'agree', label: 'I have read [how we work](/services/#how-we-work).', type: 'checkbox', hint: 'Example text: a real form keeps its own wording here.' },
    ],
    submitLabel: 'Send enquiry',
  },
};
