const relevanceGroups = [
  {
    name: 'Bereavement support',
    patterns: [
      /grief support/i,
      /bereavement/i,
      /coping with loss/i,
      /loss of a loved one/i
    ]
  },
  {
    name: 'Memorial and remembrance',
    patterns: [
      /remembering loved ones/i,
      /honor.{0,30}memory/i,
      /online memorial/i,
      /celebration of life/i
    ]
  },
  {
    name: 'Life story preservation',
    patterns: [
      /life stor(?:y|ies)/i,
      /preserv.{0,30}memories/i,
      /personal history/i,
      /life review/i
    ]
  },
  {
    name: 'Family history',
    patterns: [
      /family history/i,
      /genealogy/i,
      /future generations/i,
      /family legacy/i
    ]
  }
];

export function verifyResourceContent(
  title: string,
  text: string,
) {
  const content = title + ' ' + text;

  const evidence: string[] = [];
  let matchedPatterns = 0;

  for (const group of relevanceGroups) {
    const matches = group.patterns.filter(
      pattern => pattern.test(content)
    );

    if (matches.length > 0) {
      evidence.push(group.name);
      matchedPatterns += matches.length;
    }
  }

  const restrictedPurpose =
    /employee resources|staff portal|employee benefits|job applicants/i
      .test(title);

  const status = restrictedPurpose
    ? 'not_relevant'
    : matchedPatterns >= 2
      ? 'relevant'
      : matchedPatterns === 1
        ? 'needs_review'
        : 'not_relevant';

  return {
    status,
    matchedPatterns,
    evidence,
    requiresApproval: true,
  };
}
