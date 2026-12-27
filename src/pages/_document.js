import { Html, Head, Main, NextScript } from "next/document";

// Document holds only static, global <head> concerns (favicon).
// All SEO/meta (title, description, canonical, OG, Twitter, JSON-LD) lives in
// the page-level <Seo> component via next/head so it stays in one place.
export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <link rel="icon" href="/favicon.ico" sizes="48x48" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
