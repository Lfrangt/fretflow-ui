import { compileSong, songPerformance } from "@/lib/song-file";
import { findSong, readSong } from "@/lib/song-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Reads songs from this checkout for the person running it. A hosted site has no local songs. */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  if (process.env.NODE_ENV !== "development" && process.env.FRETFLOW_LOCAL !== "1") return reply({ detail: "Not found" }, 404);
  // Another website could point its own name at this computer; only answer to local names.
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(request.headers.get("host") ?? "")) return reply({ detail: "Not found" }, 404);
  const { id } = await context.params;
  const root = process.env.FRETFLOW_ROOT || /* turbopackIgnore: true */ process.cwd();
  const file = await findSong(root, id);
  if (!file) return reply({ detail: "This song is not on this computer." }, 404);
  const { revision, data, error } = await readSong(file);
  if (new URL(request.url).searchParams.get("since") === revision) return new Response(null, { status: 204 });
  if (error) return reply({ revision, song: null, problems: [{ level: "error", where: "file", message: error }] });
  const { song, problems } = compileSong(data);
  return reply({ revision, problems, song: song && { ...song, tab: undefined, bars: undefined, performance: songPerformance(song) } });
}
