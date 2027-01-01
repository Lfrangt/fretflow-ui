// The plugin for Claude Code and Codex is installed without the rest of this repository, so it carries its own copy of the command.
import { copyFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const plugin = path.join(root, "plugins/fretflow");
/** What is copied. tests/plugin.test.mjs fails when a copy is out of date or a file is missing. */
export const FILES = [
  "cli/fretflow.mjs", "docs/PLAY-A-SONG.md", "docs/SONG-FILE.md", "LICENSE",
  ...["song-file", "song-shapes", "song-store", "song-tab", "song-tex", "song-evidence", "score-import", "guitar-voicing"].map(name => `lib/${name}.ts`),
  ...readdirSync(path.join(root, "examples/songs")).sort().map(name => `examples/songs/${name}`)
];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const folder of ["cli", "docs", "lib", "examples"]) rmSync(path.join(plugin, folder), { recursive: true, force: true });
  for (const file of FILES) {
    mkdirSync(path.dirname(path.join(plugin, file)), { recursive: true });
    copyFileSync(path.join(root, file), path.join(plugin, file));
  }
  console.log(`Copied ${FILES.length} files. Raise "version" in both plugin.json files, or nobody gets the change.`);
}
