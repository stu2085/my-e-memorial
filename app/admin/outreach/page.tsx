import type { Metadata } from "next";
import OutreachClient from "./OutreachClient";

export const metadata: Metadata = {
  title: "Outreach Administration | MyEMemorial",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <OutreachClient />;
}
