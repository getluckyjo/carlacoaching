import { site, offers, coachingFaqs, education, type SiteEvent } from "~/data/site";

/**
 * Title helpers.
 *   pageTitle("Coaching")             → "Coaching | Carla le Roux"
 *   pageTitle("…", { raw: true })     → used as-is (title already carries the brand)
 *   pageTitle()                       → homepage default
 */
export function pageTitle(specific?: string, opts: { raw?: boolean } = {}) {
  if (!specific) return "Carla le Roux | Integral Coaching & Tarot, Cape Town";
  if (opts.raw) return specific;
  return `${specific} | ${site.brand}`;
}

export function canonical(pathname: string) {
  const trimmed = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  return new URL(trimmed, site.domain).toString();
}

/* ───────────────────── JSON-LD builders ───────────────────── */

export const personSchema = {
  "@context": "https://schema.org",
  "@type": "Person",
  "@id": `${site.domain}/#carla`,
  name: "Carla le Roux",
  url: site.domain,
  jobTitle: "Integral Coach and tarot reader",
  description:
    "Integral Coach trained through the Centre for Coaching at the UCT Graduate School of Business, and founder of Modern Muse, a tarot practice in Cape Town.",
  email: `mailto:${site.email}`,
  sameAs: [site.social.linkedin, site.social.instagram].filter(Boolean),
  alumniOf: education.map((e) => ({
    "@type": "CollegeOrUniversity",
    name: e.institution,
    description: e.qualification,
  })),
  knowsAbout: [
    "Integral Coaching",
    "Developmental coaching",
    "Tarot",
    "Reflective practice",
    "Workshop facilitation",
  ],
  address: {
    "@type": "PostalAddress",
    addressLocality: "Cape Town",
    addressRegion: "Western Cape",
    addressCountry: "ZA",
  },
};

export const organisationSchema = {
  "@context": "https://schema.org",
  "@type": "ProfessionalService",
  "@id": `${site.domain}/#practice`,
  name: site.brand,
  url: site.domain,
  email: site.email,
  founder: { "@id": `${site.domain}/#carla` },
  description: site.description,
  areaServed: "Cape Town and online",
  address: {
    "@type": "PostalAddress",
    addressLocality: "Cape Town",
    addressRegion: "Western Cape",
    addressCountry: "ZA",
  },
};

export const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${site.domain}/#website`,
  url: site.domain,
  name: site.brand,
  inLanguage: "en-ZA",
  publisher: { "@id": `${site.domain}/#practice` },
};

export const serviceSchemas = offers.map((o) => ({
  "@context": "https://schema.org",
  "@type": "Service",
  "@id": `${site.domain}${o.cta.href}#${o.slug}`,
  name: o.name,
  description: o.summary,
  provider: { "@id": `${site.domain}/#practice` },
  areaServed: "Cape Town and online",
  serviceType: o.serviceType,
}));

export function faqSchema(faqs: readonly { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs
      // Never publish an unanswered placeholder into structured data.
      .filter((f) => !f.a.startsWith("PLACEHOLDER"))
      .map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
  };
}

export const coachingFaqSchema = faqSchema(coachingFaqs);

export function breadcrumbSchema(crumbs: { name: string; url: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: c.url,
    })),
  };
}

export function articleSchema(post: {
  title: string;
  description: string;
  pubDate: Date;
  updatedDate?: Date;
  slug: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.description,
    datePublished: post.pubDate.toISOString(),
    ...(post.updatedDate ? { dateModified: post.updatedDate.toISOString() } : {}),
    author: { "@id": `${site.domain}/#carla` },
    publisher: { "@id": `${site.domain}/#practice` },
    mainEntityOfPage: `${site.domain}/journal/${post.slug}`,
    inLanguage: "en-ZA",
  };
}

export function eventSchema(e: SiteEvent) {
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    "@id": `${site.domain}/workshops-events#${e.slug}`,
    name: e.name,
    description: e.summary,
    startDate: e.start,
    endDate: e.end,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    ...(e.age === "18+" ? { typicalAgeRange: "18-" } : {}),
    location: {
      "@type": "Place",
      name: e.venue,
      address: {
        "@type": "PostalAddress",
        streetAddress: e.address.street,
        addressLocality: "Cape Town",
        postalCode: e.address.postalCode,
        addressRegion: "Western Cape",
        addressCountry: "ZA",
      },
    },
    offers: {
      "@type": "Offer",
      url: e.ticketUrl,
      price: e.priceAmount,
      priceCurrency: "ZAR",
      availability: "https://schema.org/InStock",
    },
    organizer: { "@type": "Organization", name: "Modern Muse Tarot", url: site.social.instagram },
    performer: { "@id": `${site.domain}/#carla` },
  };
}
