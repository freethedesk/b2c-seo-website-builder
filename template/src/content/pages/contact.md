---
# EXAMPLE CONTENT. The contact page: the form beside the contact details straight under the hero (after: hero), then
# the body's first section, the map after it, and the body's second section. No closing enquiry band (enquiry: false),
# since the contact block carries the form. The details list both locations (business.ts locations).
title: Contact
path: /contact/
metaTitle: "Contact Example Plumbing & Gas | Perth Plumber"
metaDescription: "Call Example Plumbing & Gas on 0491 570 156 or send a message. A made-up Perth plumber used to show this template."
h1: Contact Example Plumbing & Gas
lead: "Call, email or send a message with a few words about the job."
enquiry: false
panel: false
sections:
  - where-we-work
  - visiting
blocks:
  - type: contact
    id: enquiry
    after: hero
    title: Tell us about your plumbing job
    text: "Send the form and a plumber will get back to you."
    formLabel: Send us a message
    details:
      id: details
      title: Example Plumbing & Gas contact details
      lines:
        - label: Call
          key: phone
        - label: Email
          key: email
        - label: Facebook
          key: facebook
  - type: map
    id: map
    after: where-we-work
    title: Example Plumbing & Gas in Perth
    text: "12 Example Street, Perth WA 6000. The address is made up; the map shows Perth."
---

<h2 id="where-we-work">Where we work</h2>

This is example text. On a real site, this section says where the business goes, in its own words.

<h2 id="visiting">Visiting the office</h2>

Example text about parking and opening hours at the office, as the original states them.
