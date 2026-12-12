import type { Metadata } from "next";
import MemorialsAdminClient from "./MemorialsAdminClient";

export const metadata: Metadata = {
  title: "Memorial Administration | MyEMemorial",
  robots: { index: false, follow: false }
};

export default function Page() {
  return <MemorialsAdminClient />;
}
