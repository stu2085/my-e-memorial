import type { SupabaseClient } from '@supabase/supabase-js';
import type { assessOutreachCandidate } from './qualification';
import type { researchOutreachCandidate } from './workflow';

type QualificationResult =
  ReturnType<typeof assessOutreachCandidate> |
  Awaited<ReturnType<typeof researchOutreachCandidate>>;

export async function saveQualificationResult(
  db: SupabaseClient,
  candidateId: string,
  result: QualificationResult,
  expectedCandidate?: Record<string, string | null>
) {
  if (
    result.requiresApproval !== true ||
    result.sendingAuthorized !== false
  ) {
    throw new Error('Unsafe qualification result');
  }

  let query = db
    .from('outreach_research_candidates')
    .update({
      qualification_result: result,
      qualification_assessed_at: new Date().toISOString(),
      last_researched_at: new Date().toISOString(),
      status: 'needs_review'
    })
    .eq('id', candidateId)
    .eq('status', 'pending');

  if (expectedCandidate) {
    for (const [column, value] of Object.entries(expectedCandidate)) {
      query = value === null
        ? query.is(column, null)
        : query.eq(column, value);
    }
  }

  const { data, error } = await query
    .select('id, status, qualification_assessed_at')
    .single();

  if (error || !data) {
    throw new Error(
      'Qualification storage failed: ' +
      (error?.message || 'Candidate unavailable')
    );
  }

  return data;
}
