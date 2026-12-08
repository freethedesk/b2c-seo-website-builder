---
# EXAMPLE CONTENT. The contact page: the form beside the contact details, then the map. No closing enquiry band
# (enquiry: false), since the contact block carries the form.
title: Contact
path: /contact/
metaTitle: "Contact Example Plumbing & Gas | Perth Plumber"
metaDescription: "Call Example Plumbing & Gas on 0491 570 156 or send a message. A made-up Perth plumber used to show this template."
h1: Contact Example Plumbing & Gas
lead: "Call, email or send a message with a few words about the job."
enquiry: false
blocks:
  - type: contact
    id: enquiry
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
        - label: Open
          value: Monday to Friday, 7am to 5pm
        - label: Address
          value: 12 Example Street, Perth WA 6000
        - label: Facebook
          key: facebook
  - type: map
    id: map
    title: Example Plumbing & Gas in Perth
    text: "12 Example Street, Perth WA 6000. The address is made up; the map shows Perth."
---
