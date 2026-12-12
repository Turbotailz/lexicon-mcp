import assert from "node:assert/strict";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  jsonBody,
  resultText,
  startMock,
  withStdioServer,
  type MockReply,
  type MockServer,
  type RecordedRequest,
} from "./helpers.js";

const READ_TOKEN = "e2e-read-token-value";
const SECRET_TOKEN = "leaked-token-should-not-appear";
const PAIRED_TOKEN = "paired-token-value-001";

function pathOf(url: string): string {
  return url.split("?")[0] ?? url;
}

function specReply(req: RecordedRequest): MockReply {
  const path = pathOf(req.url);
  if (req.method === "GET" && path === "/v1/tags") {
    return {
      json: {
        data: {
          categories: [{ id: 1, label: "Energy", tags: [10] }],
          tags: [{ id: 10, label: "Peak", categoryId: 1 }],
        },
      },
    };
  }
  if (req.method === "GET" && path === "/v1/tracks") {
    return {
      json: {
        data: {
          total: 2,
          limit: 1,
          offset: 0,
          tracks: [{ id: 7, title: "Night Drive", artist: "Sample", type: "0", location: "/a.mp3", locationUnique: "a" }],
        },
      },
    };
  }
  if (req.method === "GET" && path === "/v1/search/tracks") {
    return {
      json: {
        data: {
          total: 1,
          limit: 1,
          offset: 0,
          tracks: [{ id: 7, title: "Night Drive" }],
        },
      },
    };
  }
  if (req.method === "GET" && path === "/v1/playlists") {
    return {
      json: {
        data: {
          playlists: [{ id: 3, name: "Opening", type: "2", playlists: [] }],
        },
      },
    };
  }
  if (req.method === "GET" && path === "/v1/tracks/selected") {
    return { json: { data: { ids: [7] } } };
  }
  if (req.method === "GET" && path === "/v1/playing") {
    return { json: { data: { track: null, progress: null, currentTime: null } } };
  }
  if (req.method === "GET" && path === "/v1/queue") {
    return { json: { data: { tracks: [] } } };
  }
  if (req.method === "GET" && path === "/v1/track") {
    return {
      json: {
        data: {
          track: { id: 7, title: "Night Drive", type: "0", location: "/a.mp3", locationUnique: "a" },
        },
      },
    };
  }
  if (req.method === "POST" && path === "/v1/playlist") {
    return { json: { data: { id: 42 } } };
  }
  if (req.method === "POST" && path === "/v1/control") {
    return { json: {} };
  }
  if (req.method === "POST" && path === "/v1/auth/pair") {
    return {
      json: { data: { token: PAIRED_TOKEN } },
      headers: { "X-Lexicon-Token": PAIRED_TOKEN },
    };
  }
  return { status: 404, json: { errorCode: 1, message: `unexpected ${req.method} ${path}` } };
}

function authErrorReply(): MockReply {
  return { status: 401, json: { errorCode: 9, message: "Missing token" } };
}

async function withE2e(
  handler: (req: RecordedRequest) => MockReply,
  env: Record<string, string | undefined>,
  fn: (client: Client, mock: MockServer, configDir: string) => Promise<void>,
): Promise<void> {
  const mock = await startMock(handler);
  const configDir = mkdtempSync(join(tmpdir(), "lexicon-mcp-e2e-"));
  try {
    await withStdioServer(
      {
        LEXICON_URL: mock.url,
        LEXICON_CONFIG_DIR: configDir,
        ...env,
      },
      (client) => fn(client, mock, configDir),
    );
  } finally {
    await mock.close();
    rmSync(configDir, { recursive: true, force: true });
  }
}

function jsonResult(result: unknown): Record<string, unknown> {
  return JSON.parse(resultText(result)) as Record<string, unknown>;
}

describe("stdio end to end", { timeout: 20_000 }, () => {
  it("lists tools and calls the read tools, and blocks a write", async () => {
    await withE2e(specReply, { LEXICON_TOKEN: READ_TOKEN }, async (client, mock) => {
      const listed = await client.listTools();
      const names = new Set(listed.tools.map((tool) => tool.name));
      for (const name of [
        "lexicon_ping",
        "lexicon_pair",
        "lexicon_list_tags",
        "lexicon_list_tracks",
        "lexicon_search_tracks",
        "lexicon_list_playlists",
        "lexicon_get_selected_tracks",
        "lexicon_get_playing",
        "lexicon_get_queue",
        "lexicon_control",
        "lexicon_create_playlist",
      ]) {
        assert.equal(names.has(name), true, name);
      }
      const control = listed.tools.find((tool) => tool.name === "lexicon_control");
      const schema = control?.inputSchema as {
        properties?: { release?: { type?: string }; action?: { enum?: unknown } };
      };
      assert.equal(schema.properties?.release?.type, "boolean");
      assert.equal(schema.properties?.action?.enum, undefined);
      assert.match(control?.description ?? "", /DeckConnect_FindDeckTrack/);
      assert.match(control?.description ?? "", /MusicPlayer_PreviewSelected/);

      const ping = jsonResult(await client.callTool({ name: "lexicon_ping", arguments: {} }));
      assert.equal(ping.ok, true);
      assert.equal(ping.trackCount, 2);

      const tagList = jsonResult(await client.callTool({ name: "lexicon_list_tags", arguments: {} }));
      assert.equal(tagList.error, undefined);
      assert.equal(Array.isArray(tagList.categories), true);

      const tracks = jsonResult(
        await client.callTool({ name: "lexicon_list_tracks", arguments: { limit: 1 } }),
      );
      assert.equal(tracks.total, 2);

      const search = jsonResult(
        await client.callTool({
          name: "lexicon_search_tracks",
          arguments: { filter: { bpm: ">=0" }, limit: 1 },
        }),
      );
      assert.equal(search.total, 1);

      const playlistList = jsonResult(
        await client.callTool({ name: "lexicon_list_playlists", arguments: {} }),
      );
      assert.equal(Array.isArray(playlistList.playlists), true);

      const selected = jsonResult(
        await client.callTool({ name: "lexicon_get_selected_tracks", arguments: {} }),
      );
      assert.deepEqual(selected.ids, [7]);

      const playing = jsonResult(await client.callTool({ name: "lexicon_get_playing", arguments: {} }));
      assert.equal(playing.track, null);

      const queue = jsonResult(await client.callTool({ name: "lexicon_get_queue", arguments: {} }));
      assert.deepEqual(queue.tracks, []);

      const track = jsonResult(
        await client.callTool({ name: "lexicon_get_track", arguments: { id: "selected" } }),
      );
      assert.equal((track.track as { id?: number }).id, 7);

      const blocked = jsonResult(
        await client.callTool({
          name: "lexicon_create_playlist",
          arguments: { name: "Must not write", type: "2" },
        }),
      );
      assert.match(String(blocked.error), /LEXICON_MCP_ALLOW_WRITES/);
      assert.equal(
        mock.seen.some((req) => req.method !== "GET"),
        false,
        JSON.stringify(mock.seen.map((req) => `${req.method} ${req.url}`)),
      );
      assert.equal(mock.seen[0]?.headers.authorization, `Bearer ${READ_TOKEN}`);
      assert.equal(mock.seen[0]?.headers["x-lexicon-app"], "lexicon-mcp");
    });
  });

  it("forwards a write and a control release when writes are allowed", async () => {
    await withE2e(
      specReply,
      { LEXICON_TOKEN: READ_TOKEN, LEXICON_MCP_ALLOW_WRITES: "1" },
      async (client, mock) => {
        const created = jsonResult(
          await client.callTool({
            name: "lexicon_create_playlist",
            arguments: { name: "Opening", type: "2" },
          }),
        );
        assert.equal((created.data as { id?: number }).id, 42);

        const control = jsonResult(
          await client.callTool({
            name: "lexicon_control",
            arguments: { action: "MusicPlayer_Cue", release: true },
          }),
        );
        assert.equal(control.error, undefined);

        const playlist = mock.seen.find((req) => req.method === "POST" && pathOf(req.url) === "/v1/playlist");
        const cue = mock.seen.find((req) => req.method === "POST" && pathOf(req.url) === "/v1/control");
        assert.ok(playlist);
        assert.ok(cue);
        assert.deepEqual(jsonBody(playlist), { name: "Opening", type: "2" });
        assert.deepEqual(jsonBody(cue), { action: "MusicPlayer_Cue", release: true });
      },
    );
  });

  it("pairs without sending a token and stores the new token", async () => {
    await withE2e(specReply, {}, async (client, mock, configDir) => {
      const text = resultText(await client.callTool({ name: "lexicon_pair", arguments: {} }));
      assert.match(text, /Paired "lexicon-mcp"/);
      assert.equal(text.includes(PAIRED_TOKEN), false);
      const pair = mock.seen.find((req) => pathOf(req.url) === "/v1/auth/pair");
      assert.ok(pair);
      assert.equal(pair.method, "POST");
      assert.equal(pair.headers.authorization, undefined);
      assert.equal(pair.headers["x-lexicon-app"], "lexicon-mcp");
      assert.deepEqual(jsonBody(pair), { name: "lexicon-mcp" });
      const file = join(configDir, "token.json");
      assert.equal(statSync(file).mode & 0o777, 0o600);
      assert.equal(statSync(configDir).mode & 0o777, 0o700);
      const stored = JSON.parse(await import("node:fs").then((fs) => fs.readFileSync(file, "utf8"))) as {
        token?: string;
      };
      assert.equal(stored.token, PAIRED_TOKEN);
    });
  });

  it("reports an auth error without leaking the token", async () => {
    await withE2e(authErrorReply, { LEXICON_TOKEN: SECRET_TOKEN }, async (client, mock) => {
      const body = jsonResult(await client.callTool({ name: "lexicon_ping", arguments: {} }));
      const message = String(body.error);
      assert.match(message, /error 9/);
      assert.match(message, /Settings → Local API/);
      assert.equal(message.includes(SECRET_TOKEN), false);
      assert.equal(mock.seen.length, 1);
      assert.equal(mock.seen[0]?.headers.authorization, `Bearer ${SECRET_TOKEN}`);
    });
  });
});
