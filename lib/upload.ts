// Upload sizes shared by the browser and the server (no imports: unit tests load this file directly).
// Firestore holds at most 1 MiB per document, so files are stored in 900 KB parts; a request to Vercel
// carries at most 4.5 MB, so the browser sends big files (a whole song) as slices of 4 parts each.
export const PART = 900 * 1024;
export const SLICE = 4 * PART;
export const MAX_IMAGE = 4 * 1024 * 1024;
export const MAX_AUDIO = 30 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const MAX_VIDEO = 300 * 1024 * 1024;
export const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
export const AUDIO_TYPES = ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/wav", "audio/x-wav", "audio/ogg", "audio/webm"];

// Which stored parts hold bytes start..end (inclusive).
export const partsFor = (start: number, end: number) => ({ first: Math.floor(start / PART), last: Math.floor(end / PART) });
