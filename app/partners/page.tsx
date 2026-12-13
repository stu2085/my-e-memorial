import { cache } from "react";
import type { Metadata } from "next";
import { directory } from "../../lib/published-partners";
import Directory from "./Directory";
import "./partners.css";
export const dynamic = "force-dynamic";
const read = cache(async () => {
  try {
    return await directory();
  } catch {
    return null;
  }
});
export async function generateMetadata(): Promise<Metadata> {
  const list = await read();
  return {
    title: { absolute: "Our Partners | MyEMemorial" },
    description:
      "Find organizations offering grief support, hospice care, funeral services and resources for preserving family memories.",
    alternates: { canonical: "/partners" },
    robots: { index: !!list?.length, follow: true },
  };
}
export default async function Partners() {
  const list = await read();
  return (
    <main className="partnerDirectory">
      <header>
        <p>MyEMemorial</p>
        <h1>Our Partners</h1>
        <div>
          Find organizations that help families care for a loved one, navigate
          grief and preserve memories.
        </div>
      </header>
      {list?.length ? (
        <Directory entries={list} />
      ) : (
        <section>
          <h2>
            {list
              ? "Our directory is coming soon"
              : "The directory is temporarily unavailable"}
          </h2>
          <p>
            {list
              ? "We’ll list organizations here as we review and approve them."
              : "Please try again later."}
          </p>
        </section>
      )}
      <aside>
        <h2>Suggest an organization</h2>
        <p>
          Know a resource that could help other families?{" "}
          <a href="/contact">Tell us about it</a>.
        </p>
      </aside>
    </main>
  );
}
