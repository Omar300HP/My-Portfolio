import Head from "next/head";
import ProjectsHub from "@/components/projects/ProjectsHub";

export default function ProjectsPage() {
  return (
    <>
      <Head>
        <title>Projects — Omar AbdelHalim</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta
          name="description"
          content="Interactive projects and experiments built by Omar AbdelHalim — starting with Army Clash, a real-time Three.js battle simulation."
        />
        <meta name="robots" content="index, follow" />
        <meta name="theme-color" content="#f9a91c" />
        <meta property="og:title" content="Projects — Omar AbdelHalim" />
        <meta
          property="og:description"
          content="Interactive projects and experiments built by Omar AbdelHalim — starting with Army Clash, a real-time Three.js battle simulation."
        />
        <meta property="og:image" content="https://portfolio.omar-js-script.com/assets/og-image.jpg" />
        <meta name="twitter:card" content="summary_large_image" />
      </Head>
      <ProjectsHub />
    </>
  );
}
