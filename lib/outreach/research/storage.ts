import type { SupabaseClient } from '@supabase/supabase-js';
import type { DiscoveryBatch } from './types';

export interface DiscoveryStorageResult {
  records_examined: number;
  candidates_received: number;
  candidates_inserted: number;
  duplicates_skipped: number;
  next_offset: number;
  exhausted: boolean;
}

export async function saveDiscoveryBatch(
  db: SupabaseClient,
  sourceKey: string,
  expectedOffset: number,
  batchLimit: number,
  batch: DiscoveryBatch,
): Promise<DiscoveryStorageResult> {
  const candidates = batch.organizations.map(org => ({
    source_record_id: org.sourceId,
    organization_name: org.organizationName,
    organization_type: org.organizationType,
    street: org.street,
    city: org.city,
    state: org.state,
    zip: org.zip,
    phone: org.phone,
    country: org.country,
    website_url: org.websiteUrl ?? null,
    source_category: org.sourceCategory ?? null,
    source_release: org.sourceRelease ?? null,
    source_provenance: org.sourceProvenance ?? null,
  }));

  const { data, error } = await db.rpc(
    'outreach_save_discovery_batch',
    {
      p_source_key: sourceKey,
      p_expected_offset: expectedOffset,
      p_batch_limit: batchLimit,
      p_records_examined: batch.recordsExamined,
      p_candidates: candidates,
    },
  );

  if (error) {
    throw new Error(
      `Discovery storage failed: ${error.message}`,
    );
  }

  if (!data || typeof data.next_offset !== 'number') {
    throw new Error('Invalid discovery storage response');
  }

  return data as DiscoveryStorageResult;
}
