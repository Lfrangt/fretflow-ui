"use client";

import { useEffect, useRef, useState } from "react";
import type { CompiledSong, SongProblem, songPerformance } from "@/lib/song-file";

export type LocalSong = Omit<CompiledSong, "tab" | "bars"> & { performance: ReturnType<typeof songPerformance> };
type Reply = { revision: string; song: LocalSong | null; problems: SongProblem[] };

/** Loads the song named in the address, then follows its file while the page is open. */
export function useLocalSong(onSong: (song: LocalSong, refresh: boolean) => void) {
  const latest = useRef(onSong); latest.current = onSong;
  const [error, setError] = useState("");
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("song");
    if (!id) return;
    let revision = "", loaded = false, stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      let missing = false;
      try {
        const response = await fetch(`/api/local-songs/${encodeURIComponent(id!)}?since=${revision}`, { cache: "no-store" });
        if (stopped) return;
        missing = response.status === 404;
        if (missing) { revision = ""; setError("This song is not on this computer."); }
        else if (response.status === 200) {
          const reply = await response.json() as Reply;
          if (stopped) return;
          revision = reply.revision;
          // A half-finished edit keeps the last playable version on screen.
          const problem = reply.problems.find(item => item.level === "error");
          setError(problem ? `${problem.where}: ${problem.message}` : "");
          if (reply.song) { latest.current(reply.song, loaded); loaded = true; }
        } else if (response.status !== 204) setError("The local song could not be read.");
      } catch { if (!stopped && !loaded) setError("The local song could not be read."); }
      if (!stopped) timer = setTimeout(check, missing ? 4000 : 1500);
    }
    void check();
    return () => { stopped = true; clearTimeout(timer); };
  }, []);
  return error;
}
