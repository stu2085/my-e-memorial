import type { SupabaseClient } from '@supabase/supabase-js';
import type { DiscoveredOrganization } from './types';
import type { OfficialWebsiteEvidence } from './ownership';
import { researchOutreachCandidate } from './workflow';
import { saveQualificationResult } from './qualification-storage';
import { getPermittedResearchPages } from './permissions';

export async function researchAndStoreCandidate(
  db: SupabaseClient,
  candidateId: string,
  evidence?: OfficialWebsiteEvidence
) {
  const { data: candidate, error } = await db
    .from('outreach_research_candidates')
    .select('*')
    .eq('id', candidateId)
    .eq('status', 'pending')
    .single();

  if (error || !candidate) {
    throw new Error('Pending research candidate unavailable');
  }

  if (!candidate.website_url) {
    throw new Error('Candidate website unavailable');
  }

  const { data: source, error: sourceError } = await db
    .from('outreach_research_sources')
    .select('source_url')
    .eq('source_key', candidate.source_key)
    .single();

  if (sourceError || !source) {
    throw new Error('Candidate discovery source unavailable');
  }

  const organization: DiscoveredOrganization = {
    sourceId: candidate.source_record_id,
    organizationName: candidate.organization_name,
    organizationType: candidate.organization_type,
    street: candidate.street,
    city: candidate.city,
    state: candidate.state,
    zip: candidate.zip,
    phone: candidate.phone,
    country: candidate.country,
    discoverySourceUrl: source.source_url,
    discoveryMethod: candidate.source_key
  };

  const requiredFields = [
    'id',
    'source_key',
    'source_record_id',
    'organization_name',
    'organization_type',
    'website_url',
    'state',
    'country',
    'updated_at'
  ];

  const optionalFields = [
    'street', 'city', 'zip', 'phone'
  ];

  const expectedCandidate: Record<string, string | null> = {};

  for (const field of requiredFields) {
    const value = candidate[field];

    if (typeof value !== 'string' || !value.trim()) {
      throw new Error('Invalid candidate field: ' + field);
    }

    expectedCandidate[field] = value;
  }

  for (const field of optionalFields) {
    const value = candidate[field];

    if (value !== null && typeof value !== 'string') {
      throw new Error('Invalid candidate field: ' + field);
    }

    expectedCandidate[field] = value;
  }

  if (
    candidate.id !== candidateId ||
    candidate.country !== 'US' ||
    !/^[A-Z]{2}$/.test(candidate.state) ||
    ![
      'funeral_home', 'hospice', 'grief_support',
      'senior_living', 'genealogy', 'memorial_resource'
    ].includes(candidate.organization_type)
  ) {
    throw new Error('Invalid candidate identity');
  }

  const permittedPageUrls = await getPermittedResearchPages(
    db,
    candidate.id,
    candidate.website_url
  );

  const revalidatePermission = async (pageUrl: string) => {
    const currentPermissions = await getPermittedResearchPages(
      db,
      candidate.id,
      candidate.website_url
    );

    return currentPermissions.includes(pageUrl);
  };

  const result = await researchOutreachCandidate(
    db,
    organization,
    candidate.website_url,
    permittedPageUrls,
    revalidatePermission,
    evidence
  );

  const saved = await saveQualificationResult(
    db,
    candidate.id,
    result,
    expectedCandidate
  );

  return { result, saved };
}
