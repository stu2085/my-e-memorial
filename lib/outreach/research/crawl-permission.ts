import robotsParser from 'robots-parser';
import { validateWebsiteUrl } from './network-security';
import { downloadRobots } from './download';

const USER_AGENT = 'MyEMemorialResearch';

export interface CrawlPermission {
  allowed: boolean;
  reason: string;
  crawlDelaySeconds: number;
}

export function evaluateRobotsRules(
  pageUrl: string,
  robotsText: string,
): CrawlPermission {
  const url = validateWebsiteUrl(pageUrl);
  const robotsUrl =
    new URL('/robots.txt', url.origin).href;

  const robots = robotsParser(
    robotsUrl,
    robotsText
  );

  const allowed =
    robots.isAllowed(url.href, USER_AGENT) === true;

  const delay = robots.getCrawlDelay(USER_AGENT);

  return {
    allowed,
    reason: allowed
      ? 'robots_allowed'
      : 'robots_disallowed_or_unknown',
    crawlDelaySeconds: Math.max(
      3,
      typeof delay === 'number' &&
      Number.isFinite(delay) ? delay : 0
    ),
  };
}

export async function checkCrawlPermission(
  pageUrl: string,
): Promise<CrawlPermission> {
  try {
    const url = validateWebsiteUrl(pageUrl);
    const result = await downloadRobots(url.href);

    return evaluateRobotsRules(
      url.href,
      result.html
    );
  } catch {
    return {
      allowed: false,
      reason: 'robots_unavailable_or_unsafe',
      crawlDelaySeconds: 3,
    };
  }
}
