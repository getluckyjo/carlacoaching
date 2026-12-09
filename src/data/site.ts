/**
 * Site-wide content. Single source of truth.
 *
 * Dec 2026: the site was repositioned around coaching and tarot only. The
 * consulting, learning-design and e-learning content (practice areas, case
 * studies, clients, metrics, the CV timeline) came out with it and lives in git
 * history. Copy here comes from Carla's own writing – her Integral Coaching
 * explainer and the Modern Muse press release in
 * .claude/skills/carla-voice/references/.
 *
 * Edit here and it propagates everywhere.
 */

export const site = {
  name: "Carla le Roux",
  brand: "Carla le Roux",
  /** Canonical. carlaleroux.co.za is also owned and should 301 here.
   *  Must stay in lockstep with `site` in astro.config.mjs. */
  domain: "https://www.carlaleroux.com",
  tagline: "Coaching and tarot for the question underneath the question.",
  strapline: "Integral Coaching · Modern Muse tarot · Workshops & events",
  description:
    "Carla le Roux – Integral Coach and tarot reader in Cape Town. One-to-one coaching, Modern Muse tarot readings, workshops and events, for people at a turning point.",
  locale: "en-ZA",
  /** Hosted on Gmail. The CV's carla.potgter@gmail.com contains a typo
   *  and must never ship – this is the address of record. */
  email: "hello@carlaleroux.com",
  location: "Cape Town, South Africa",
  reach: "In person in Cape Town, and online",
  /** WhatsApp number in international format, digits only (e.g. "27821234567").
   *  Empty until Carla confirms which number to publish – the WhatsApp buttons
   *  only render once this is set. */
  whatsapp: "27638488065",
  social: {
    /** The CV lists /carlapotgieter against a Carla le Roux brand name.
     *  Keep or migrate – open question, PROJECT.md §10. */
    linkedin: "https://www.linkedin.com/in/carlapotgieter",
    instagram: "https://www.instagram.com/modernmuse_tarot",
  },
  legal: {
    operator: "Carla le Roux",
    informationOfficer: "Carla le Roux", // POPIA s.55–56
    legalEntity: "Carla le Roux (Sole Proprietor)",
  },
} as const;

/** A wa.me link, or undefined while no number is published. */
export const whatsappHref = (text?: string) =>
  site.whatsapp
    ? `https://wa.me/${site.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ""}`
    : undefined;

/* ─────────────────────────── Offers ───────────────────────────
 * The four ways in. One practice – helping people see the question underneath
 * the question – reached through coaching, a reading, a class or a night out.
 * Prices go on in phase 2, once Carla has set them. */

export type Offer = {
  slug: string;
  name: string;
  eyebrow: string;
  icon: "conversation" | "starEight" | "convene" | "spark";
  chip: "pink" | "star-gold" | "blue" | "gold";
  summary: string;
  cta: { label: string; href: string };
  /** For the Service JSON-LD. */
  serviceType: string;
};

export const offers: readonly Offer[] = [
  {
    slug: "coaching",
    name: "Integral Coaching",
    eyebrow: "One to one",
    icon: "conversation",
    chip: "pink",
    summary:
      "A coaching container of 12 sessions – sometimes 5 – for when you know what you want and can't quite get there. Not to fix you. To see what way of being is producing the results you have, and build the capacities for what comes next.",
    cta: { label: "About coaching", href: "/coaching" },
    serviceType: "Integral Coaching",
  },
  {
    slug: "tarot",
    name: "Modern Muse tarot",
    eyebrow: "Readings",
    icon: "starEight",
    chip: "star-gold",
    summary:
      "Less about predicting the future, more about making space to reflect. You bring the situation, the cards hold still, and we find the question underneath it. In person in Cape Town or online.",
    cta: { label: "About readings", href: "/modern-muse" },
    serviceType: "Tarot reading",
  },
  {
    slug: "workshops",
    name: "Workshops",
    eyebrow: "In a small group",
    icon: "spark",
    chip: "gold",
    summary:
      "Small-group sessions on tarot as a reflective practice, and on the questions coaching asks. Dates are announced on the events page and on Instagram first.",
    cta: { label: "Workshops & events", href: "/workshops-events" },
    serviceType: "Workshop",
  },
  {
    slug: "events",
    name: "Events",
    eyebrow: "In good company",
    icon: "convene",
    chip: "blue",
    summary:
      "Cursed Thursdays, the Cape Town tarot night, plus Modern Muse readings at festivals, weddings and private events. For people who prefer their existential revelations in company.",
    cta: { label: "What's on", href: "/workshops-events" },
    serviceType: "Tarot readings for events",
  },
];

/* ─────────────────────────── Manifesto ─────────────────────────── */

export const manifesto = {
  kicker: "Human beings are not problems to be solved.",
  body: [
    "We are complex, meaning-making systems. Most of the time we already know what we're deciding. What we don't have is a way to say it out loud, to someone, and see it clearly.",
    "Coaching asks what you want to achieve, and who you are being while you pursue it. A tarot reading asks the same thing with a deck on the table, and a good deal more laughter.",
  ],
  /** Set on its own line, in ink rather than soft ink. */
  pivot: "Two doors into one practice.",
  after: [
    "Neither is fortune telling, and neither is about fixing you. Both are about creating the conditions to see yourself more clearly – and then deciding what to do with what you see.",
  ],
  pullquote:
    "The stories and symbols we use to understand our lives have the power to shape who we become.",
} as const;

/* ─────────────────────────── Audiences ─────────────────────────── */

export type Audience = {
  heading: string;
  icon: "network" | "conversation" | "convene";
  punch: readonly string[];
  body: string;
  close: string;
  cta: { label: string; href: string };
};

export const audiences: readonly Audience[] = [
  {
    heading: "At a turning point",
    icon: "conversation",
    punch: ["You know something", "needs to change."],
    body: "A new role, the end of something, a decision you keep circling. You have the awareness – maybe even the feedback – but not yet the way through. Coaching gives that the time and structure it deserves.",
    close: "Space to think. Courage to act.",
    cta: { label: "About coaching", href: "/coaching" },
  },
  {
    heading: "For the curious",
    icon: "network",
    punch: ["One question.", "One deck. One hour."],
    body: "You don't need to believe anything in particular. Bring the situation, and we'll lay cards and talk until the real question turns up. Occasionally, a mild existential revelation.",
    close: "Reflect, laugh, unravel slightly.",
    cta: { label: "Book a reading", href: "/modern-muse" },
  },
  {
    heading: "For hosts",
    icon: "convene",
    punch: ["Something better", "than a fortune teller."],
    body: "Modern Muse reads at festivals, weddings and private events around Cape Town – readings that get people talking to each other, not just to the cards.",
    close: "Unexpected conversations included.",
    cta: { label: "Workshops & events", href: "/workshops-events" },
  },
];

/* ─────────────────────────── Credentials ─────────────────────────── */

export const education: readonly { qualification: string; institution: string; year: string }[] = [
  { qualification: "Honours, Creative Brand Leadership", institution: "Vega School of Brand Leadership", year: "2012" },
  { qualification: "Master of Arts, English Studies", institution: "Stellenbosch University", year: "2009" },
  { qualification: "International Exchange", institution: "Utrecht University, Netherlands", year: "2007–2008" },
  { qualification: "Honours, English Studies", institution: "Stellenbosch University", year: "2006" },
];

export const development: readonly { name: string; year: string }[] = [
  { name: "Professional Coaching Programme, UCT GSB", year: "In progress" },
  { name: "Coaching for Development, UCT GSB", year: "2024" },
];

/* ─────────────────────────── FAQs ─────────────────────────── */

export type Faq = { q: string; a: string };

export const coachingFaqs: readonly Faq[] = [
  {
    q: "What kind of coaching is this?",
    a: "Integral coaching – a developmental approach rather than a remedial one. It works with the whole person instead of one dimension of them, and it draws on organisational and systems thinking as much as on individual development, because leaders don't operate in isolation from the systems around them.",
  },
  {
    q: "What are your coaching credentials?",
    a: "I completed Coaching for Development at the UCT Graduate School of Business' Centre for Coaching in 2024 and am currently completing the Professional Coaching Programme there, working towards professional accreditation, expected November 2026. The Centre for Coaching's programmes are internationally recognised, drawing on the Integral Coaching methodology developed by New Ventures West, San Francisco, and aligned with the standards of the International Coaching Federation (ICF). Alongside my formal training, I bring several years of experience supporting individuals through change within leadership and executive education programmes, combining academic rigour with a practical understanding of the complex environments in which people work and grow.",
  },
  {
    // Lengths are hers: the 12-session container is named in her own client
    // explainer, the 5-session one in a quote she sent a coachee. Fees stay off
    // the site until she sets them.
    q: "How long is an engagement?",
    a: "We work in coaching containers rather than one-off sessions. A typical engagement is around 12 sessions, although a shorter five-session journey can work well for a more focused question or specific transition. The work usually unfolds over several months, because meaningful change needs space to develop – between sessions there are practices and reflections to carry into everyday life, since the real work of coaching happens not only in the conversation, but in how new ways of seeing and acting begin to show up in the world. We'll agree the shape of the journey together upfront, making sure the approach fits what you're hoping to explore and create.",
  },
];

/* ---------------- What's on ---------------- */

/**
 * Dated public events. Listed on /workshops-events and the homepage while
 * they're upcoming, with Event JSON-LD. "Upcoming" is decided at build time,
 * so a past event drops off at the next deploy. Facts come from the ticket
 * page – don't add a date, price or venue that isn't published there.
 */
export type SiteEvent = {
  slug: string;
  name: string;
  kicker: string;
  start: string; // ISO with +02:00
  end: string;
  venue: string;
  address: { street: string; locality: string; postalCode: string };
  price: string;
  priceAmount: number;
  age?: string;
  summary: string;
  ticketUrl: string;
};

export const events: readonly SiteEvent[] = [
  {
    slug: "cursed-thursdays-2026-12-10",
    name: "Cursed Thursdays: Tarot Night & Alchemical Cocktails",
    kicker: "The last one of 2026",
    start: "2026-12-10T18:30:00+02:00",
    end: "2026-12-10T21:00:00+02:00",
    venue: "The Secret Gin Bar",
    address: { street: "64A Wale St", locality: "Cape Town City Centre", postalCode: "8000" },
    price: "R300, with an alchemical cocktail by Inzalo Agave",
    priceAmount: 300,
    age: "18+",
    summary:
      "One night, two tables. Bring your cards to the readers' meet-up at 18:30 for a short workshop and the spread of the night, or book a half-hour slot and have your cards read by the collective.",
    ticketUrl: "https://www.quicket.co.za/events/374060-cursed-thursdays-tarot-night-alchemical-cocktails-2026/",
  },
];

export const upcomingEvents = (now = new Date()) =>
  events.filter((e) => new Date(e.end) > now).sort((a, b) => a.start.localeCompare(b.start));
