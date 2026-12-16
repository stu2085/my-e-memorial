"use client";

export async function openIncludedPresentation(memorialId: number | string, token: string) {
  const response = await fetch("/api/celebration-presentations/from-memorial", {
    method: "POST", credentials: "include", cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ memorialId }),
  });
  const result = await response.json();
  if (!response.ok || !result?.url) {
    throw new Error(result?.error || "The Celebration of Life Presentation could not be opened.");
  }
  window.location.assign(result.url);
  return true;
}
