import type { Metadata } from "next";
import { HeroDemo } from "@/components/hero-demo/HeroDemo";
import { HeroPanel } from "@/components/HeroPanel";
import { PromoVideo } from "@/components/PromoVideo";
import { StructuredData } from "@/components/StructuredData";
import { localizedAlternates } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { alternates: await localizedAlternates("/") };
}

/**
 * The home page opens on one screen: a dark stage with the panel on the left (its nav
 * swaps the panel between Home, How it works and Privacy) and a working demo of Heard
 * on the right. On narrower screens the two stack. The promo video sits below.
 */
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 pt-4 pb-10 sm:px-6 sm:pt-6 sm:pb-12 xl:max-w-none xl:p-4">
      <div className="hero-stage relative xl:h-[calc(100dvh-2rem)] xl:min-h-[44rem] xl:rounded-[32px]">
        <HeroPanel />
        <HeroDemo />
      </div>
      <PromoVideo />
      <StructuredData />
    </main>
  );
}
