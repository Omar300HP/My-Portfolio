import Head from "next/head";
import { person } from "@/content/portfolio";

// Production URL — single source of truth for canonical / OG / structured data.
// Keep in sync with public/robots.txt and public/sitemap.xml.
export const SITE_URL = "https://portfolio.omar-js-script.com";

const TITLE = "Omar AbdelHalim, Senior Full-Stack Engineer: AI, 3D and web";
const DESCRIPTION =
  "Omar AbdelHalim builds AI, 3D and full-stack products. More than five years of 3D and AI software for dentistry at 3sixty and Atomica AI, now Senior Full-Stack Engineer at Omnix in the UAE.";
const OG_IMAGE = `${SITE_URL}/assets/og-image.jpg`;

export default function Seo() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: person.name,
    jobTitle: "Senior Full-Stack Engineer",
    worksFor: { "@type": "Organization", name: "Omnix" },
    url: SITE_URL,
    image: OG_IMAGE,
    email: `mailto:${person.email}`,
    sameAs: [person.github, person.linkedin],
    knowsAbout: [
      "React",
      "Next.js",
      "TypeScript",
      "Three.js",
      "react-three-fiber",
      "WebGL",
      "Frontend Architecture",
      "Node.js",
      "AI products",
    ],
  };

  return (
    <Head>
      <title>{TITLE}</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="description" content={DESCRIPTION} />
      <meta
        name="keywords"
        content="Omar AbdelHalim, senior full-stack engineer, AI products, 3D web apps, React, Next.js, Node.js, TypeScript, Three.js, react-three-fiber, WebGL, Omnix, UAE"
      />
      <meta name="author" content={person.name} />
      <meta name="robots" content="index, follow" />
      <meta name="theme-color" content="#f9a91c" />
      <link rel="canonical" href={`${SITE_URL}/`} />

      {/* Open Graph */}
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={person.name} />
      <meta property="og:title" content={TITLE} />
      <meta property="og:description" content={DESCRIPTION} />
      <meta property="og:url" content={`${SITE_URL}/`} />
      <meta property="og:image" content={OG_IMAGE} />
      <meta property="og:image:alt" content={`${person.name} — portfolio`} />
      <meta property="og:locale" content="en_US" />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={TITLE} />
      <meta name="twitter:description" content={DESCRIPTION} />
      <meta name="twitter:image" content={OG_IMAGE} />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </Head>
  );
}
