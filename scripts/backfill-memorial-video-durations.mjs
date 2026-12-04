import { createClient } from "@supabase/supabase-js";
import {
  getMuxVideoDurationSeconds,
  memorialVideoDurationRows,
  parseVideoUrls,
} from "../lib/memorial-video-metadata.ts";

const apply = process.argv.includes("--apply");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  throw new Error("Configure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const pageSize = 100;
let affectedMemorials = 0;
let missingVideos = 0;
let repairedVideos = 0;
let failedMemorials = 0;

for (let offset = 0; ; offset += pageSize) {
  const { data: memorials, error } = await supabase
    .from("memorials")
    .select("id, slug, video_urls, video_notes")
    .order("id")
    .range(offset, offset + pageSize - 1);
  if (error) throw error;

  for (const memorial of memorials) {
    const playbackIds = parseVideoUrls(memorial.video_urls);
    if (playbackIds.length === 0) continue;

    try {
      const { data: rows, error: lookupError } = await supabase
        .from("memorial_videos")
        .select("playback_id, duration_seconds")
        .eq("memorial_id", memorial.id);
      if (lookupError) throw lookupError;

      const byPlaybackId = new Map(rows.map((row) => [row.playback_id, row.duration_seconds]));
      const missingIds = [...new Set(playbackIds)].filter((id) => !(Number(byPlaybackId.get(id)) > 0));
      if (missingIds.length === 0) continue;
      affectedMemorials++;
      missingVideos += missingIds.length;
      console.log(`${memorial.slug}: ${missingIds.length} missing duration(s)`);
      if (!apply) continue;

      for (const playbackId of missingIds) {
        const seconds = Math.ceil(await getMuxVideoDurationSeconds(playbackId));
        const { data: current, error: currentError } = await supabase
          .from("memorials").select("video_urls, video_notes").eq("id", memorial.id).single();
        if (currentError) throw currentError;
        const currentIds = parseVideoUrls(current.video_urls);
        if (!currentIds.includes(playbackId)) continue;

        const [row] = memorialVideoDurationRows(
          memorial.id, currentIds, current.video_notes, new Map([[playbackId, seconds]]),
        );
        const result = byPlaybackId.has(playbackId)
          ? await supabase.from("memorial_videos")
              .update({ duration_seconds: seconds })
              .eq("memorial_id", memorial.id).eq("playback_id", playbackId)
              .or("duration_seconds.is.null,duration_seconds.lte.0")
          : await supabase.from("memorial_videos").insert(row);
        if (result.error) throw result.error;
        repairedVideos++;
      }
    } catch (error) {
      failedMemorials++;
      console.error(`${memorial.slug}: ${error.message}`);
    }
  }

  if (memorials.length < pageSize) break;
}

console.log({ apply, affectedMemorials, missingVideos, repairedVideos, failedMemorials });
if (failedMemorials > 0) process.exitCode = 1;
