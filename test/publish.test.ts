import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function npmEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, npm_config_update_notifier: "false" };
  for (const key of Object.keys(env)) {
    if (key.startsWith("npm_lifecycle") || key === "npm_command" || key === "npm_config_ignore_scripts") {
      delete env[key];
    }
  }
  return env;
}

interface PackedFile {
  path?: string;
  filename?: string;
}

function packedPath(entry: PackedFile | string): string {
  if (typeof entry === "string") return entry;
  return entry.path ?? entry.filename ?? "";
}

describe("publish readiness", { timeout: 120_000 }, () => {
  it("keeps Node 18 and version 0.3.0", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
      version: string;
      engines: { node: string };
    };
    assert.equal(pkg.version, "0.3.0");
    assert.equal(pkg.engines.node, ">=18");
  });

  it("ships only the package, dist, README, and LICENSE", () => {
    const raw = execFileSync("npm", ["pack", "--dry-run", "--json"], {
      cwd: root,
      encoding: "utf8",
      env: npmEnv(),
    });
    const parsed = JSON.parse(raw) as Array<{ filename?: string; files?: Array<PackedFile | string> }>;
    const files = (parsed[0]?.files ?? []).map(packedPath).filter(Boolean);
    assert.ok(files.length > 0, raw);
    const allowed = new Set(["package.json", "README.md", "LICENSE", "CHANGELOG.md"]);
    for (const file of files) {
      const name = file.replace(/^package\//, "");
      const ok = allowed.has(name) || (name.startsWith("dist/") && !name.startsWith("dist/test"));
      assert.equal(ok, true, name);
    }
    const names = files.map((file) => file.replace(/^package\//, ""));
    assert.ok(names.includes("package.json"));
    assert.ok(names.includes("README.md"));
    assert.ok(names.includes("LICENSE"));
    assert.ok(names.includes("dist/bin/cli.js"));
    assert.ok(names.includes("dist/src/server.js"));
    assert.equal(names.some((name) => name.startsWith("dist/test")), false);
    assert.equal(names.some((name) => name.startsWith("src/") || name.startsWith("test/")), false);
  });

  it("runs --help and --version from the packed tarball", () => {
    const packDir = mkdtempSync(join(tmpdir(), "lexicon-mcp-pack-"));
    const installDir = mkdtempSync(join(tmpdir(), "lexicon-mcp-install-"));
    try {
      const raw = execFileSync("npm", ["pack", "--json", "--pack-destination", packDir], {
        cwd: root,
        encoding: "utf8",
        env: npmEnv(),
        timeout: 60_000,
      });
      const packed = JSON.parse(raw) as Array<{ filename?: string }>;
      const filename = packed[0]?.filename;
      assert.ok(filename, raw);
      const tarball = join(packDir, filename);
      execFileSync("npm", ["install", "--no-fund", "--no-audit", "--ignore-scripts", tarball], {
        cwd: installDir,
        encoding: "utf8",
        env: npmEnv(),
        timeout: 90_000,
      });
      const version = execFileSync("npx", ["--no-install", "lexicon-mcp", "--version"], {
        cwd: installDir,
        encoding: "utf8",
        env: npmEnv(),
        timeout: 30_000,
      }).trim();
      const help = execFileSync("npx", ["--no-install", "lexicon-mcp", "--help"], {
        cwd: installDir,
        encoding: "utf8",
        env: npmEnv(),
        timeout: 30_000,
      });
      assert.equal(version, "0.3.0");
      assert.match(help, /LEXICON_TOKEN/);
      assert.match(help, /lexicon-mcp pair/);
    } finally {
      rmSync(packDir, { recursive: true, force: true });
      rmSync(installDir, { recursive: true, force: true });
    }
  });

  it("keeps the smoke script read-only and documented", () => {
    const source = readFileSync(join(root, "scripts", "smoke.mjs"), "utf8");
    assert.match(source, /ping\(/);
    assert.match(source, /listTags\(/);
    assert.match(source, /listTracks\(/);
    assert.match(source, /searchTracks\(/);
    assert.match(source, /listPlaylists\(/);
    assert.match(source, /getSelectedTrackIds\(/);
    assert.match(source, /getPlaying\(/);
    assert.match(source, /getQueue\(/);
    assert.doesNotMatch(source, /apiPost|apiPatch|apiDelete|updateTrack|createPlaylist|pairApp|runControl/);
    const readme = readFileSync(join(root, "README.md"), "utf8");
    assert.match(readme, /npm run smoke/);
    assert.match(readme, /DeckConnect_FindDeckTrack/);
    assert.match(readme, /"release": true/);
    assert.match(readme, /renamed `Direct2Cdj_\*` to `DeckConnect_\*`/);
    assert.doesNotMatch(readme, /"action": "Direct2Cdj/);
    assert.doesNotMatch(readme, /Settings → Integrations → Local API/);
    const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
    assert.match(changelog, /## 0\.3\.0/);
    assert.match(changelog, /release/);
  });
});
