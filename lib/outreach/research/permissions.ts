import type { SupabaseClient } from '@supabase/supabase-js';
import { validateWebsiteUrl } from './network-security';

export async function getPermittedResearchPages(
  db: SupabaseClient,
  candidateId: string,
  websiteUrl: string
): Promise<string[]> {
  const website = validateWebsiteUrl(websiteUrl);
  const now = new Date().toISOString();

  const { data, error } = await db
    .from('outreach_website_permissions')
    .select('page_url, permission_basis, reviewed_at, expires_at')
    .eq('candidate_id', candidateId)
    .eq('website_url', website.href)
    .is('revoked_at', null)
    .lte('reviewed_at', now)
    .gt('expires_at', now);

  if (error || !Array.isArray(data)) {
    throw new Error('Website permission lookup failed');
  }

  const permitted = new Set<string>();

  for (const record of data) {
    if (![
      'terms_explicitly_allow',
      'written_permission',
      'owned_website'
    ].includes(record.permission_basis)) {
      continue;
    }

    const reviewed = Date.parse(record.reviewed_at);
    const expires = Date.parse(record.expires_at);
    const current = Date.now();

    if (
      !Number.isFinite(reviewed) ||
      !Number.isFinite(expires) ||
      reviewed > current ||
      expires <= current
    ) {
      continue;
    }

    try {
      const page = validateWebsiteUrl(record.page_url);

      if (page.origin === website.origin) {
        permitted.add(page.href);
      }
    } catch {
      continue;
    }
  }

  return [...permitted];
}
