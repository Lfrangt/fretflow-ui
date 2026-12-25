# FretFlow

**From a clip to your next riff. 从喜欢的片段，到下一次练习。**

FretFlow is an open-source guitar practice app with a bilingual fretboard, editable chord progressions, audio/video analysis, and score import. Try it at [fretflow.io](https://www.fretflow.io).

This repository includes the current web app, the separately hosted Python analysis worker, tests, model setup scripts and deployment templates. Notes, rhythm and fingering estimates remain reviewable **Beta** drafts, not a verified transcription of the original performance.

## What you can do

- Practice chord progressions with animated interval labels, Roman numerals and connected voicings.
- Edit chords, choose a fret range, pin fingerings, slow playback and loop a progression or pair of chords.
- Click fretboard positions to find possible chord names, audition the shape and add it to practice.
- Explore four electric-guitar tone starting points with gain, EQ, delay and reverb controls and a synthesized comparison phrase. These are manual references, not automatic tone recognition.
- Use the mobile layout and Focus mode; switch English / 中文 without clearing your work.
- Import text, ChordPro, MusicXML/MXL or Guitar Pro chord symbols for practice.
- Analyze an uploaded video/audio clip with ChordMini and Basic Pitch; optionally remove vocals or isolate guitar with Demucs.
- Review and edit results, compare original and simulated playback, and export PDF chord charts or Beta notation, chord TXT/CSV, MIDI, MusicXML and Guitar Pro files.
- Manually assign detected notes to Guitar 1 / Guitar 2, view and audition either part, and export separate instrument tracks in MIDI, MusicXML and Guitar Pro. This does not separate two guitars in mixed audio.

## Ask your coding agent for a song

If you use Claude Code or Codex, paste this into it, with your song:

```text
Clone https://github.com/Lfrangt/fretflow-ui, read docs/PLAY-A-SONG.md in it, and make me a guitar version of <your song>.
```

It installs FretFlow on your computer, writes the chords and TAB, checks that a hand can play them, and opens the song on the fretboard. Then keep talking: "simpler", "add a fill here", "make that a ninth chord". The page follows along. It uses the agent you already have; FretFlow needs no account or API key.

Already cloned? Open your agent in the folder and name a song, or run `node cli/fretflow.mjs make "<your song>"`. To see it without an agent:

```sh
node cli/fretflow.mjs setup
node cli/fretflow.mjs open amazing-grace
```

From a song name alone, the agent writes what it knows, so check it by ear. With a recording you have, it can listen first: see [the guide](docs/PLAY-A-SONG.md) and [the song format](docs/SONG-FILE.md).

**中文**：把上面那句话连同歌名贴给你的 Claude Code 或 Codex，它会在你自己的电脑上装好 FretFlow、写好和弦与六线谱并打开指板。之后直接说「简单一点」「这里加点花」，页面会跟着变。用的是你已有的 agent，不需要 FretFlow 账号或 API key。

## Run the web app

Use **Node.js 22.18 or newer** and npm. Node.js 24 is recommended.

```sh
git clone https://github.com/Lfrangt/fretflow-ui.git
cd fretflow-ui
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Chord practice and score import work without a model worker or paid API key. Video/audio analysis requires the separate worker below. Build hooks prepare the alphaTab assets automatically.

## Run audio/video analysis locally

Install Python 3.11, [uv](https://docs.astral.sh/uv/) and FFmpeg (including ffprobe), then:

```sh
npm run setup:audio
npm run setup:vocals
# Optional: six-stem guitar isolation
npm run setup:separation
# Terminal 1
npm run worker
# Terminal 2
npm run dev
```

The web app connects to `http://127.0.0.1:8771` in development. Setup downloads pinned third-party code/models and checks model hashes; these downloads are not part of the Git repository. The default transcription preparation removes vocals. Choose **Original audio** if you have only installed the base models.

See [transcription setup and limits](docs/MEDIA-TRANSCRIPTION.md). The older `/api/analyze-audio` route can optionally use Klangio or a separate ChordMini API; its provider settings are in `.env.example`. The current `/api/transcription` worker does not require those paid-provider settings.

## Hosted deployment

Deploy the Next.js frontend and the Python worker separately. Production has no fallback to a local worker. Configure these server-side values on the appropriate services:

| Variable | Purpose |
| --- | --- |
| `FRETFLOW_WORKER_URL` | Worker URL used by the frontend server |
| `FRETFLOW_WORKER_TOKEN` | Matching private secret on frontend and worker |
| `FRETFLOW_HOSTED=1` | Enable signed browser-session ownership on both services |
| `FRETFLOW_ALLOWED_ORIGINS` | Allowed frontend origins on the worker |

See [hosted configuration](docs/HOSTING-500-US.md) and [VPS templates](ops/vps/README.md). Browser sessions are isolated; account login and cross-device history are not implemented. Run your own worker for a fork rather than pointing it at the public demo's private service.

Vercel Web Analytics can be enabled separately in your project dashboard. Operational analysis logs use `scripts/summarize-analysis.mjs`; they cover only jobs observed in the supplied log window. See the [September maintenance notes](docs/MAINTENANCE-2026-09-15.md).

## Checks

```sh
npm test
npm run build
npm run typecheck
# After setting up the Python environment and FFmpeg:
npm run test:audio
```

An optional [GitHub Actions template](docs/frontend-ci.yml.example) runs these frontend checks on Node.js 24. Copy it to `.github/workflows/ci.yml` using a credential with workflow-write permission to enable it; it is not active yet.

Build before the standalone type check in a fresh checkout so Next.js generates route types. Real model smoke checks and dataset benchmarks are documented separately; unit tests do not establish transcription accuracy on arbitrary music.

## Assets and licenses

Application code is [MIT licensed](LICENSE). Third-party software, fonts, soundfonts, models and photographs retain their own terms; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

The guitar soundfont is included with its license and provenance. Model weights, datasets, user recordings, outputs, credentials and local verification captures are excluded. The optional Dream Guitar picker bundles Fender product photography retrieved from Fender's official store pages; per-photo sources and calibration are versioned in `public/assets/dream-guitars/sources.json`, and `scripts/fetch-dream-guitars.py` can re-retrieve the references. These photographs are not covered by the repository's MIT license and no redistribution or commercial-use license has been verified; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Contribute / 一起共建

欢迎反馈练琴时遇到的问题，也欢迎改进移动端、无障碍体验、翻译、指型和音频分析。

- [Report a bug or suggest a feature](https://github.com/Lfrangt/fretflow-ui/issues).
- Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.
- For audio issues, include your device/browser and reproduction steps. Share only recordings you have permission to publish; keep private media out of public issues.

Further guides: [score import and fingering](docs/SCORE-IMPORT-FINGERING.md), [practice playback](docs/PRACTICE-PERFORMANCE.md), [mobile behavior](docs/MOBILE-PRACTICE.md), [transcription quality](docs/TRANSCRIPTION-QUALITY.md).
