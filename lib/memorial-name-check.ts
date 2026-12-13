const nameFields = [
  "full_name", "first_name", "middle_name", "last_name", "maiden_name", "nickname"
] as const;

// Match complete terms, including letters separated by punctuation or spaces.
// Keep this list specific to allegations in names, never narrative fields.
const allegations = [
  "adultery", "adulterer", "adulteress", "fraud", "fraudster", "scammer",
  "cheater", "thief", "rapist", "murderer", "beware of", "no integrity"
];
const accusation = new RegExp(
  "(?:^|[^\\p{L}\\p{M}])(?:" +
    allegations.map(term => [...term.replace(/ /g, "")].join("[\\p{P}\\p{S}\\s]*")).join("|") +
    ")(?![\\p{L}\\p{M}])", "iu"
);

export function flaggedMemorialNames(record: Record<string, unknown>): string[] {
  const parts = nameFields.map(field => {
    const value = record[field];
    return typeof value === "string" ? value.trim() : "";
  });
  const combined = parts.slice(1, 4).filter(Boolean).join(" ");
  const matches = (name: string) => {
    const normalized = name.normalize("NFKC").replace(/\p{Cf}/gu, "");
    return accusation.test(normalized);
  };
  const flagged = [...new Set(parts)].filter(matches);
  if (!parts.slice(1, 4).some(matches) && matches(combined)) flagged.push(combined);
  return flagged;
}
