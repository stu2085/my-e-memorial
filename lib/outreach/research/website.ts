import { setTimeout as wait } from 'node:timers/promises';
import { validateWebsiteUrl } from './network-security';
import { checkCrawlPermission } from './crawl-permission';
import { downloadWebsite } from './download';
import { extractWebsiteContent } from './html';

export type ResearchPermissionCheck =
  (pageUrl: string) => Promise<boolean>;

export async function researchWebsite(
  pageUrl: string,
  revalidatePermission: ResearchPermissionCheck
) {
  const url = validateWebsiteUrl(pageUrl);

  if (!(await revalidatePermission(url.href))) {
    return {
      status: 'skipped' as const,
      reason: 'website_permission_unconfirmed'
    };
  }

  const permission = await checkCrawlPermission(url.href);

  if (!permission.allowed) {
    return {
      status: 'skipped' as const,
      reason: permission.reason
    };
  }

  if (!Number.isFinite(permission.crawlDelaySeconds) ||
      permission.crawlDelaySeconds > 60) {
    return {
      status: 'skipped' as const,
      reason: 'crawl_delay_requires_review'
    };
  }

  const delay = Math.max(
    3,
    permission.crawlDelaySeconds
  );

  await wait(delay * 1000);

  if (!(await revalidatePermission(url.href))) {
    return {
      status: 'skipped' as const,
      reason: 'website_permission_expired_or_revoked'
    };
  }

  const page = await downloadWebsite(url.href);

  const content = extractWebsiteContent(
    page.html,
    page.url
  );

  return {
    status: 'researched' as const,
    url: page.url,
    bytes: page.bytes,
    crawlDelaySeconds: delay,
    title: content.title,
    text: content.text,
    links: content.links,
    mailtoLinks: content.mailtoLinks
  };
}
