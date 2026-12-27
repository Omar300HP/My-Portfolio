import Head from "next/head";
import ArmyClash from "@/components/projects/army-clash/ArmyClash";

export default function ArmyClashPage() {
  return (
    <>
      <Head>
        <title>Army Clash — Omar AbdelHalim</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta
          name="description"
          content="Army Clash — a real-time, agent-based army battle simulation built with Three.js and react-three-fiber. Compose two armies and watch the winner emerge."
        />
        <meta name="robots" content="index, follow" />
        <meta name="theme-color" content="#f9a91c" />
        <meta property="og:title" content="Army Clash — Omar AbdelHalim" />
        <meta
          property="og:description"
          content="Army Clash — a real-time, agent-based army battle simulation built with Three.js and react-three-fiber. Compose two armies and watch the winner emerge."
        />
        <meta property="og:image" content="https://portfolio.omar-js-script.com/assets/og-image.jpg" />
        <meta name="twitter:card" content="summary_large_image" />
      </Head>
      <ArmyClash />
    </>
  );
}
