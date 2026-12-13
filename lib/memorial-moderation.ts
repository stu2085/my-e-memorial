import "server-only";
import type { ModerationReviewSession } from "./memorial-moderation-reviews";

export const MODERATED_TEXT_FIELDS = [
  "full_name",
  "first_name",
  "middle_name",
  "last_name",
  "maiden_name",
  "nickname",
  "obituary",
  "life_story",
  "military_branch",
  "military_years",
  "military_rank",
  "military_deployments",
  "great_grandparents_names",
  "grandparents_father_side",
  "grandparents_mother_side",
  "parents_names",
  "siblings_names",
  "spouse_names",
  "children_names",
  "grandchildren_names",
  "great_grandchildren_names",
  "cemetery_name",
  "grave_section",
  "grave_row",
  "grave_plot",
  "grave_directions",
  "ashes_location_description",
  "places_lived",
  "places_worked",
  "schools_attended",
  "awards_won",
  "gallery_photo_captions",
  "gallery_photo_notes",
  "video_notes",
  "video_link_notes",
  "favorite_song_notes",
  "funeral_venue_name",
  "funeral_address"
] as const;

const prohibitedWords =
  /\b(fuck|fucking|fucker|motherfucker|motherfucking|shit|bullshit|cunt)\b/i;

const blockedCategories = [
  "sexual",
  "sexual/minors",
  "hate",
  "hate/threatening",
  "harassment",
  "harassment/threatening",
  "violence/graphic",
  "self-harm/instructions"
];

function collectText(value: unknown): string[] {
  if (typeof value === "string") {
    return value.trim() ? [value] : [];
  }

  if (Array.isArray(value)) {
    return value.flatMap(collectText);
  }

  if (value && typeof value === "object") {
    return Object.values(value).flatMap(collectText);
  }

  return [];
}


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

export async function checkMemorialName(
  record: Record<string, unknown>,
  getReview: () => Promise<ModerationReviewSession>
) {
  const names = flaggedMemorialNames(record);
  if (!names.length) return null;
  const review = await getReview();
  const field = "memorial_name";
  const name = names.find(value => !review.isApproved("text", field, value));
  if (!name) return null;
  const result = await review.reject("text", field, name, name);
  return {
    ...result,
    error: "Please enter only the person's name. Remove accusations or warnings from the name fields. " + result.error
  };
}

export async function screenMemorialText(
  payload: Record<string, unknown>,
  previous: Record<string, unknown>,
  review: ModerationReviewSession
): Promise<{ error: string; status: number } | null> {
  const unavailable = {
    error: "Content screening is temporarily unavailable. Please try again.",
    status: 503
  };

  try {
    const entries: {
      field: string;
      raw: string;
      blocked: boolean;
      restricted: boolean;
    }[] = [];

    const chunks: {
      index: number;
      text: string;
    }[] = [];

    for (const field of MODERATED_TEXT_FIELDS) {
      if (!(field in payload)) continue;

      const existing = new Set(collectText(previous[field]));

      for (const raw of new Set(collectText(payload[field]))) {
        if (existing.has(raw)) continue;

        const normalized = raw
          .normalize("NFKC")
          .replace(/[\u200B-\u200D\uFEFF]/g, "");

        const index = entries.length;

        entries.push({
          field,
          raw,
          blocked: prohibitedWords.test(normalized),
          restricted: false
        });

        for (
          let start = 0;
          start < normalized.length;
          start += 5500
        ) {
          chunks.push({
            index,
            text: normalized.slice(start, start + 6000)
          });
        }
      }
    }

    const checkName = () => checkMemorialName({ ...previous, ...payload }, async () => review);
    if (!entries.length) return await checkName();

    const key = process.env.OPENAI_MODERATION_API_KEY;

    if (!key) return unavailable;

    for (let i = 0; i < chunks.length; i += 12) {
      const batch = chunks.slice(i, i + 12);

      const response = await fetch(
        "https://api.openai.com/v1/moderations",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: "omni-moderation-latest",
            input: batch.map(item => item.text)
          }),
          signal: AbortSignal.timeout(20000)
        }
      );

      if (!response.ok) return unavailable;

      const result = await response.json();

      if (
        !Array.isArray(result.results) ||
        result.results.length !== batch.length
      ) {
        return unavailable;
      }

      for (let j = 0; j < batch.length; j++) {
        const categories = result.results[j]?.categories;

        if (!categories) return unavailable;

        const entry = entries[batch[j].index];

        if (
          blockedCategories.some(
            category => categories[category] === true
          )
        ) {
          entry.blocked = true;
        }

        if (categories["sexual/minors"] === true) {
          entry.restricted = true;
        }
      }
    }

    for (const entry of entries) {
      if (entry.restricted) {
        return review.reject(
          "text",
          entry.field,
          entry.raw,
          "",
          false
        );
      }
    }

    for (const entry of entries) {
      if (
        entry.blocked &&
        !review.isApproved("text", entry.field, entry.raw)
      ) {
        return review.reject(
          "text",
          entry.field,
          entry.raw,
          entry.raw
        );
      }
    }

    return await checkName();

  } catch {
    return unavailable;
  }
}
