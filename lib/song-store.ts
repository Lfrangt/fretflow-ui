import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

/** Songs live next to the code, one JSON file each. The songs folder is never committed. */
export const SONG_FOLDERS = ["songs", "examples/songs"];
export const isSongId = (id: string) => id.length <= 120 && /^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u.test(id);

export function songId(title: string) {
  return title.normalize("NFKC").toLowerCase().replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
}

export async function findSong(root: string, id: string) {
  if (!isSongId(id)) return null;
  for (const folder of SONG_FOLDERS) {
    const file = path.join(root, folder, `${id}.json`);
    if (await stat(file).then(info => info.isFile(), () => false)) return file;
  }
  return null;
}

export async function readSong(file: string): Promise<{ revision: string; data: unknown; error: string | null }> {
  const text = await readFile(file, "utf8");
  const revision = createHash("sha256").update(text).digest("hex").slice(0, 16);
  try { return { revision, data: JSON.parse(text), error: null }; }
  catch (error) { return { revision, data: null, error: `This file is not valid JSON: ${(error as Error).message}` }; }
}

export async function listSongs(root: string) {
  const songs: { id: string; file: string; example: boolean }[] = [];
  for (const folder of SONG_FOLDERS) {
    const names = await readdir(path.join(root, folder)).catch(() => [] as string[]);
    for (const name of names.sort()) {
      const id = name.replace(/\.json$/, "");
      if (name.endsWith(".json") && isSongId(id) && !songs.some(song => song.id === id)) songs.push({ id, file: path.join(folder, name), example: folder !== "songs" });
    }
  }
  return songs;
}
