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

With Claude Code or Codex, install the plugin once (it needs Node.js 22.18 or newer):

```sh
# Claude Code
claude plugin marketplace add Lfrangt/fretflow-ui
claude plugin install fretflow@fretflow

# Codex
codex plugin marketplace add Lfrangt/fretflow-ui
codex plugin add fretflow@fretflow
```

Start a new session and name a song: "Use FretFlow to make me an easy version of Amazing Grace". Your agent writes the chords and TAB, checks that a hand can play them, and opens the song in the classroom on [www.fretflow.io](https://www.fretflow.io). Then keep talking: "simpler", "add a fill here", "make that a ninth chord".

It runs on your computer with the agent you already have: FretFlow needs no account or API key, and the song travels in the part of the address that browsers do not send to a server.

The part is written by your own AI and can contain wrong notes, so check it by ear, above all when it only had the name of the song. With a recording you have, it can listen first: that analysis also runs on your computer and is a download of several GB (macOS or Linux; WSL on Windows). See [the guide](docs/PLAY-A-SONG.md) and [the song format](docs/SONG-FILE.md).

In a clone of this repository you can do the same without the plugin: open your agent in the folder, or try `node cli/fretflow.mjs send amazing-grace`. `setup` and `open` practise without the internet.

**中文**：用 Claude Code 或 Codex 的人，按上面的命令装一次插件，开一个新会话，直接说「用 FretFlow 帮我扒一首《茉莉花》，简单一点」。你自己的 agent 写好和弦与六线谱，自动在 www.fretflow.io 的课堂里打开。之后说「这里加点花」，它改完再发一次。谱是你自己的 AI 写的，可能写错，要用耳朵核对。用的是你已有的 agent，不需要 FretFlow 账号或 API key。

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
