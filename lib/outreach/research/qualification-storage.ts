import type { SupabaseClient } from '@supabase/supabase-js';
import type { assessOutreachCandidate } from './qualification';

type QualificationResult =
  ReturnType<typeof assessOutreachCandidate>;

export async function saveQualificationResult(
  db: SupabaseClient,
  candidateId: string,
  result: QualificationResult
) {
  if (
    result.requiresApproval !== true ||
    result.sendingAuthorized !== false
  ) {
    throw new Error('Unsafe qualification result');
  }

  const { data, error } = await db
    .from('outreach_research_candidates')
    .update({
      qualification_result: result,
      qualification_assessed_at: new Date().toISOString(),
      last_researched_at: new Date().toISOString(),
      status: 'needs_review'
    })
    .eq('id', candidateId)
    .eq('status', 'pending')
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
