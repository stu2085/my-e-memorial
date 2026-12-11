export interface BacklinkOpportunity {
  resourcePageUrl: string;
  relevanceScore: number;
  relevanceReason: string;
  status: 'needs_review';
}

const resourcePatterns = [
  { pattern: /grief|bereavement/, score: 100, reason: 'Grief or bereavement support' },
  { pattern: /family.resources|family.support/, score: 95, reason: 'Family resources or support' },
  { pattern: /life.stor|life.review/, score: 90, reason: 'Life story preservation' },
  { pattern: /remembrance|memorial|tribute/, score: 85, reason: 'Memorial and remembrance resources' },
  { pattern: /genealogy|family.history/, score: 85, reason: 'Family history preservation' },
  { pattern: /helpful.links|helpful.resources/, score: 80, reason: 'Helpful links and resources' },
  { pattern: /resources|support/, score: 70, reason: 'General resources or support' },
  { pattern: /activities|life.enrichment/, score: 60, reason: 'Resident activities or life enrichment' },
];

export function identifyBacklinkOpportunities(
  websiteUrl: string,
  links: string[],
): BacklinkOpportunity[] {
  const website = new URL(websiteUrl);

  if (website.protocol !== 'https:' ||
      website.username || website.password) {
    throw new Error('Invalid website URL');
  }

  const opportunities = new Map<
    string, BacklinkOpportunity
  >();

  for (const raw of links) {
    let url: URL;
    let pathname: string;

    try {
      url = new URL(raw, website);
      pathname = decodeURIComponent(
        url.pathname
      ).toLowerCase();
    } catch {
      continue;
    }

    if (url.origin !== website.origin ||
        url.username || url.password ||
        url.search) continue;

    url.hash = '';

    if (/login|sign-in|privacy|terms|careers|employment|payment|checkout|admin/.test(pathname))
      continue;

    if (/\.(pdf|zip|jpg|jpeg|png|docx?)$/i.test(pathname))
      continue;

    const matches = resourcePatterns
      .filter(rule => rule.pattern.test(pathname))
      .sort((a, b) => b.score - a.score);

    if (!matches.length) continue;

    const best = matches[0];

    opportunities.set(url.href, {
      resourcePageUrl: url.href,
      relevanceScore: best.score,
      relevanceReason: best.reason,
      status: 'needs_review',
    });
  }

  return [...opportunities.values()]
    .sort((a, b) =>
      b.relevanceScore - a.relevanceScore
    )
    .slice(0, 10);
}
