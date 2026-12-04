export function parseVideoUrls(
  value: string[] | string | null | undefined
): string[] {
  if (Array.isArray(value)) {
    return value.filter(Boolean);
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);

      if (Array.isArray(parsed)) {
        return parsed.filter(Boolean);
      }
    } catch {
      return value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }

  return [];
}

export function getBaseVideoMinutes(
  plan: string | null | undefined
) {
  switch ((plan || "").trim().toLowerCase()) {
    case "basic":
      return 15;
    case "plus":
      return 30;
    case "premium":
      return 60;
    default:
      return 0;
  }
}

export async function getMuxVideoDurationSeconds(
  playbackId: string
) {
  const tokenId = process.env.MUX_TOKEN_ID || "";
  const tokenSecret =
    process.env.MUX_TOKEN_SECRET || "";

  if (!tokenId || !tokenSecret) {
    throw new Error(
      "Mux is not configured, so video duration could not be verified."
    );
  }

  const authorization =
    "Basic " +
    Buffer.from(
      `${tokenId}:${tokenSecret}`
    ).toString("base64");

  const playbackLookupResponse = await fetch(
    `https://api.mux.com/video/v1/playback-ids/${encodeURIComponent(
      playbackId
    )}`,
    {
      method: "GET",
      headers: {
        Authorization: authorization,
        "Content-Type": "application/json",
      },
      cache: "no-store",
    }
  );

  const playbackLookupResult =
    await playbackLookupResponse.json();

  if (!playbackLookupResponse.ok) {
    throw new Error(
      `Could not look up Mux playback ID ${playbackId}.`
    );
  }

  const assetId =
    playbackLookupResult?.data?.object?.type ===
    "asset"
      ? String(
          playbackLookupResult?.data?.object?.id ||
            ""
        ).trim()
      : "";

  if (!assetId) {
    throw new Error(
      `Mux playback ID ${playbackId} is not associated with a video asset.`
    );
  }

  const assetResponse = await fetch(
    `https://api.mux.com/video/v1/assets/${encodeURIComponent(
      assetId
    )}`,
    {
      method: "GET",
      headers: {
        Authorization: authorization,
        "Content-Type": "application/json",
      },
      cache: "no-store",
    }
  );

  const assetResult = await assetResponse.json();

  if (!assetResponse.ok) {
    throw new Error(
      `Could not retrieve the Mux asset for playback ID ${playbackId}.`
    );
  }

  const durationSeconds = Number(
    assetResult?.data?.duration || 0
  );

  if (
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    throw new Error(
      `Mux did not return a valid duration for playback ID ${playbackId}.`
    );
  }

  return durationSeconds;
}

export class MemorialVideoLimitError extends Error {}

export async function prepareMemorialVideoDurations({
  playbackIds,
  previousPlaybackIds,
  knownDurations,
  plan,
  extraMinutes,
}: {
  playbackIds: string[];
  previousPlaybackIds: string[];
  knownDurations: Map<string, number>;
  plan: string;
  extraMinutes: number;
}) {
  const previousIds = new Set(previousPlaybackIds);
  const hasNewVideos = playbackIds.some((id) => !previousIds.has(id));
  const verifiedDurations = new Map<string, number>();
  let usedSeconds = 0;

  for (const playbackId of new Set(playbackIds)) {
    const storedDuration = knownDurations.get(playbackId);
    const isExisting = previousIds.has(playbackId);
    if (isExisting && storedDuration && storedDuration > 0) {
      usedSeconds += storedDuration;
      continue;
    }

    const duration = await getMuxVideoDurationSeconds(playbackId);
    if (!isExisting && duration > 300) {
      throw new MemorialVideoLimitError("Each uploaded video may be up to 5 minutes.");
    }

    const savedSeconds = Math.ceil(duration);
    verifiedDurations.set(playbackId, savedSeconds);
    usedSeconds += savedSeconds;
  }

  const allowedMinutes = getBaseVideoMinutes(plan) + Math.max(0, extraMinutes);
  if (hasNewVideos && usedSeconds > allowedMinutes * 60) {
    throw new MemorialVideoLimitError(
      `These videos exceed the memorial's ${allowedMinutes}-minute video allowance.`
    );
  }

  return verifiedDurations;
}

export function memorialVideoDurationRows(
  memorialId: number,
  playbackIds: string[],
  notes: unknown,
  durations: Map<string, number>,
) {
  return Array.from(durations, ([playbackId, durationSeconds]) => {
    const index = playbackIds.indexOf(playbackId);
    return {
      memorial_id: memorialId,
      playback_id: playbackId,
      duration_seconds: durationSeconds,
      note: Array.isArray(notes) ? String(notes[index] ?? "") : "",
      sort_order: index,
      original_filename: "",
      file_size: 0,
      processing_status: "ready",
    };
  });
}
