import { Hero } from "@/components/Hero";
import { site } from "@/lib/site";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-6 py-24">
      <Hero title={site.name} description={site.description} />
    </main>
  );
}
