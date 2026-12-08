import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MEASUREMENT_ID, eventForLink, sendEvent } from '../src/lib/measure.ts';

const BOOKING = 'https://bookings.example.com/acme';

test('a link is measured by where it goes', () => {
  assert.equal(eventForLink('tel:+61800000000'), 'call_click');
  assert.equal(eventForLink('mailto:hello@example.com'), 'email_click');
  assert.equal(eventForLink('https://www.google.com/maps/dir/?api=1&destination=Acme'), 'directions_click');
  assert.equal(eventForLink('https://maps.app.goo.gl/abc123'), 'directions_click');
  assert.equal(eventForLink('https://maps.google.com/?q=Acme'), 'directions_click');
  assert.equal(eventForLink(BOOKING, BOOKING), 'booking_click');
});

test('every other link sends nothing', () => {
  assert.equal(eventForLink('/contact/#enquiry', BOOKING), null);
  assert.equal(eventForLink('https://www.facebook.com/acme', BOOKING), null);
  assert.equal(eventForLink('https://www.google.com/search?q=acme'), null);
  assert.equal(eventForLink(BOOKING), null);
});

test('a main action that opens the map is a directions press, not a booking', () => {
  const map = 'https://www.google.com/maps/dir/?api=1&destination=Acme+Store';
  assert.equal(eventForLink(map, map), 'directions_click');
});

test('a measurement ID is "G-" then capitals and digits', () => {
  assert.ok(MEASUREMENT_ID.test('G-AB12CD34EF'));
  for (const wrong of ['', 'UA-12345-1', 'g-ab12cd34ef', 'G-', "G-X');alert(1);('", 'GTM-ABC123']) assert.ok(!MEASUREMENT_ID.test(wrong), wrong);
});

test('with no tag on the page, sending an event does nothing', () => {
  assert.doesNotThrow(() => sendEvent('call_click', { area: 'header' }));
});
