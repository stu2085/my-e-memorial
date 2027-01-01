// A Facebook link observed on an already permitted official website page.
// This helper never requests Facebook or extracts Facebook profile data.
export function officialFacebookLink(links: string[]): string | undefined {
  const found = new Set<string>();
  for (const raw of links) {
    try {
      const u = new URL(raw);
      if (u.protocol !== "https:" || u.username || u.password || u.port ||
          !["facebook.com","www.facebook.com","m.facebook.com"].includes(u.hostname.toLowerCase())) continue;
      const p = u.pathname.split("/").filter(Boolean);
      if (p.length===1 && p[0]==="profile.php") {
        const id=u.searchParams.get("id");
        if(id && /^\d{5,24}$/.test(id)) found.add("https://www.facebook.com/profile.php?id="+id);
      } else if (p.length===1 && /^[a-z0-9._-]{2,100}$/i.test(p[0]) &&
        !/^(share|sharer|sharer\.php|share\.php|login|logout|help|watch|groups|events|marketplace|reel|reels|stories|plugins|dialog|settings|people|pages|home\.php|index\.php)$/i.test(p[0])) {
        found.add("https://www.facebook.com/"+p[0].toLowerCase());
      }
    } catch { /* Ignore malformed or relative links. */ }
  }
  return found.size===1 ? [...found][0] : undefined;
}
