---
# EXAMPLE CONTENT for a made-up business. Home: HomeHero, then blocks in the order listed (reviews, split, picker,
# cards, steps, photos, map) and the closing enquiry band. No body.
title: Home
path: /
metaTitle: "Plumber and Gas Fitter in Perth | Example Plumbing & Gas"
metaDescription: "Example Plumbing & Gas is a made-up Perth plumber used to show this template: hot water systems, blocked drains and gas fitting."
h1: Plumbers and gas fitters for Perth homes
kicker: Licensed for plumbing and gas work
lead: "Hot water repairs and replacements, blocked drains and gas fitting for homes across Perth. A plumber looks at the job and tells you what it will take before any work starts."
image: /images/hero.png
imageAlt: "Example photo: a plumber's van parked outside a brick house"
rating: true
blocks:
  # The plan's order is the page's: the reviews come straight under the hero because they are listed first.
  - type: reviews
    id: reviews
  - type: split
    id: about
    title: A small Perth plumbing team that turns up when it says it will
    paragraphs:
      - "This is example text. On a real site, this block carries two or three short paragraphs from the business's own About page, beside one of its own photos."
      - "The words say who the business is, where it works and what it is known for, in its own voice."
    image: /images/team.png
    imageAlt: "Example photo: two plumbers standing beside their van"
    link:
      label: More about the team
      href: /about/
  - type: picker
    id: help
    title: What do you need fixed?
    lead: "Choose the job you have in mind."
    items:
      - label: No hot water
        href: /services/hot-water-systems/
      - label: A blocked drain or toilet
        href: /services/blocked-drains/
      - label: A new gas cooktop or heater
        href: /services/gas-fitting/
    closing:
      label: All plumbing services
      href: /services/
  - type: cards
    id: services
    title: Hot water, drains and gas fitting in Perth
    lead: "Each card is a page's own title, summary and photo."
    cards:
      - /services/hot-water-systems/
      - /services/blocked-drains/
      - /services/gas-fitting/
    link:
      label: See every service
      href: /services/
  - type: steps
    id: how-it-works
    title: How a job with Example Plumbing & Gas works
    steps:
      - title: Tell us what is wrong
        text: "Call 0491 570 156 or send the form with a few words about the job."
      - title: We look and quote
        text: "A plumber looks at the job and tells you what it will take before any work starts."
      - title: The work is done
        text: "The job is done, tested and left tidy."
  - type: photos
    id: recent-work
    title: Recent plumbing and gas work in Perth
    photos:
      - file: /images/work-hot-water.png
        alt: "Example photo: a hot water system after fitting"
        caption: Hot water system, fitted
        href: /services/hot-water-systems/
      - file: /images/work-drain.png
        alt: "Example photo: a cleared drain at an inspection opening"
        caption: Drain, cleared
        href: /services/blocked-drains/
      - file: /images/work-gas.png
        alt: "Example photo: a gas heater after connection"
        caption: Gas heater, connected
        href: /services/gas-fitting/
        # The part of the photo its tile keeps.
        focus: right
  # The areas served, in one sentence beside the map: the base, then the nearest suburbs the business itself names,
  # ten at most (npm run areas). Never a list of suburbs.
  - type: map
    id: area
    title: Plumbing across Perth's inner suburbs
    text: "Based in Perth, Example Plumbing & Gas works right across the inner suburbs, including Example North, Sampleton, Demo Heights and Example South. The business and its suburbs are made up."
---
