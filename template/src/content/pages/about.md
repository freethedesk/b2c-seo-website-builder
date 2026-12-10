---
# EXAMPLE CONTENT. A fixed page with its body across the page (panel: false), a photo under one section, the
# logos placed after the licences section (inside the body), then the people band: a card each.
title: About
path: /about/
metaTitle: "About Example Plumbing & Gas | Perth Plumber"
metaDescription: "About Example Plumbing & Gas, a made-up Perth plumbing business used to show this template."
h1: About Example Plumbing & Gas
lead: "A made-up plumbing business, here to show how a page of plain text reads in this template."
summary: "Who we are and how we work."
image: /images/team.png
imageAlt: "Example photo: two plumbers standing beside their van"
panel: false
sections:
  - who-we-are
  - licences
photos:
  - file: /images/van.png
    alt: "Example photo: a plumber's van with its side door open"
    section: who-we-are
blocks:
  - type: badges
    after: licences
    label: Memberships and awards
    items:
      - file: /images/badge-member.png
        alt: Example Trade Group member
        href: https://www.example.com/trade-group
      - file: /images/badge-award.png
        alt: Example Safety Award
  # A card each. A person with no photo has none; a `bio` in place of the `line`s draws each photo beside it.
  - type: people
    id: team
    title: The people you will deal with
    people:
      - name: Sam Example
        role: Owner and licensed plumber
        image: /images/owner.png
        imageAlt: "Example photo: the owner, a made-up plumber"
        focus: upper
        line: Example text. One short line in the business's own words.
      - name: Alex Sample
        role: Gas fitter
        image: /images/plumber.png
        imageAlt: "Example photo: a made-up gas fitter"
        line: Example text. What this person does, as the original says it.
      - name: Jo Example
        role: Office and bookings
        line: Example text. The original has no photo of Jo.
---

<h2 id="who-we-are">Who we are</h2>

This is example text. On a real site, this page tells the business's own story in its own words: who started it, how
long it has been working and what kind of work it does most.

<h2 id="licences">Licences and insurance</h2>

A real page states only the licences the business itself publishes, with their numbers as it writes them.
