#!/usr/bin/env node
/**
 * Read-only smoke test against a running Lexicon.
 * Uses LEXICON_TOKEN when set, otherwise the token saved by `lexicon-mcp pair`.
 * Never calls a write: no POST, PATCH, or DELETE.
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
if (!existsSync(join(root, "dist", "src", "resources", "tracks.js"))) {
  console.error("FAIL  build missing");
  console.error("      Run npm run build, then npm run smoke.");
  process.exit(1);
}

const auth = await import("../dist/src/auth.js");
const tracks = await import("../dist/src/resources/tracks.js");
const tags = await import("../dist/src/resources/tags.js");
const playlists = await import("../dist/src/resources/playlists.js");
const player = await import("../dist/src/resources/player.js");

function target() {
  if (process.env.LEXICON_URL?.trim()) return process.env.LEXICON_URL.trim();
  const host = process.env.LEXICON_HOST?.trim() || "localhost";
  const port = process.env.LEXICON_PORT?.trim() || "48624";
  return `http://${host}:${port}`;
}

function authLabel() {
  try {
    const name = auth.appName();
    if (auth.tokenFromEnv()) return `LEXICON_TOKEN (app ${name})`;
    if (auth.readStoredToken(name)) return `saved token file (app ${name})`;
    return `none (app ${name})`;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return `invalid (${message})`;
  }
}

function unreachable(err) {
  const message = err instanceof Error ? err.message : String(err);
  return /ECONNREFUSED|ENOTFOUND|EHOSTUNREACH|Cannot reach Lexicon/.test(message);
}

const checks = [
  [
    "ping",
    async () => {
      const result = await tracks.ping();
      return `trackCount=${result.trackCount} tagCategories=${result.tagCategories}`;
    },
  ],
  [
    "list tags",
    async () => {
      const data = await tags.listTags();
      const categories = data.categories?.length ?? 0;
      const tagCount = data.tags?.length ?? 0;
      return `categories=${categories} tags=${tagCount}`;
    },
  ],
  [
    "list tracks",
    async () => {
      const result = await tracks.listTracks({ limit: 1 });
      return `total=${result.total} page=${result.tracks.length}`;
    },
  ],
  [
    "search tracks",
    async () => {
      const result = await tracks.searchTracks({ filter: { bpm: ">=0" }, limit: 1 });
      return `total=${result.total} page=${result.tracks.length}`;
    },
  ],
  [
    "list playlists",
    async () => {
      const tree = await playlists.listPlaylists();
      return `playlists=${tree.length}`;
    },
  ],
  [
    "selected tracks",
    async () => {
      const ids = await tracks.getSelectedTrackIds();
      return `ids=${ids.length}`;
    },
  ],
  [
    "playing",
    async () => {
      const playing = await player.getPlaying();
      const track =
        playing && typeof playing === "object" && "track" in playing ? playing.track : undefined;
      return track ? "track loaded" : "no track";
    },
  ],
  [
    "queue",
    async () => {
      const queue = await player.getQueue();
      const queued =
        queue && typeof queue === "object" && "tracks" in queue && Array.isArray(queue.tracks)
          ? queue.tracks.length
          : 0;
      return `tracks=${queued}`;
    },
  ],
];

console.log("lexicon-mcp smoke (read-only)");
console.log(`Target: ${target()}`);
console.log(`Auth: ${authLabel()}`);
console.log("");

let passed = 0;
let failed = 0;
let skipped = 0;
let stop = false;

for (const [name, run] of checks) {
  if (stop) {
    console.log(`SKIP  ${name}`);
    skipped += 1;
    continue;
  }
  try {
    const detail = await run();
    console.log(`PASS  ${name}`);
    if (detail) console.log(`      ${detail}`);
    passed += 1;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.log(`FAIL  ${name}`);
    console.log(`      ${message}`);
    failed += 1;
    if (unreachable(err)) stop = true;
  }
}

console.log("");
console.log(`${passed} passed, ${failed} failed, ${skipped} skipped`);
process.exit(failed + skipped > 0 ? 1 : 0);
