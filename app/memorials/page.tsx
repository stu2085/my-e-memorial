import type { Metadata } from "next";
import MemorialsClient from "./MemorialsClient";
import { memorialServiceSchema } from "../lib/memorial-service-schema";

const memorialSearchMessage =
  "Are you looking for the best way to remember and honor your loved one? Create an online memorial and preserve their life story with MyEMemorial.";

export const metadata: Metadata = {
  title: {
    absolute: "Memorial Websites to Honor a Loved One | MyEMemorial",
  },
  description: memorialSearchMessage,
  keywords: [
    "online memorial",
    "memorial website",
    "memorial websites",
    "create a memorial website",
    "memorial website for loved one",
    "digital memorial",
    "online obituary",
    "memorial page",
    "tribute website",
    "life story memorial",
    "funeral memorial",
    "celebration of life presentation",
    "memorial slideshow",
    "cemetery memorial",
    "family memorial",
  ],
  alternates: {
    canonical: "/memorials",
  },
  openGraph: {
    title: "Memorial Websites to Honor a Loved One | MyEMemorial",
    description:
      "Every loved one has a story worth remembering. Create a beautiful online memorial to honor their life and share photos, videos, stories and memories.",
    url: "/memorials",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Memorial Websites to Honor a Loved One | MyEMemorial",
    description:
      "Every loved one has a story worth remembering. Create a beautiful online memorial to honor their life and share photos, videos, stories and memories.",
  },
};

export default function MemorialsPage() {
  const serviceJsonLd = memorialServiceSchema(
    "MyEMemorial",
    "Create an online memorial to honor a loved one and preserve their life story, photos, videos and cherished memories.",
    "/memorials",
    true
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(serviceJsonLd),
        }}
      />
      <MemorialsClient introduction={memorialSearchMessage} />
    </>
  );
}
