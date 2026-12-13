"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
export default function PartnerFooterLink() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/partners/availability", { signal: controller.signal })
      .then(async (r) => {
        if (r.ok && (await r.json()).available === true) setVisible(true);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return visible ? (
    <Link className="whitespace-nowrap hover:text-stone-800" href="/partners">
      Our Partners
    </Link>
  ) : null;
}
