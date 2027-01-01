#!/usr/bin/env node
// FretFlow on your own computer. No dependencies here: `setup` must run before npm install.
import { spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openAsBlob, openSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { deflateRawSync } from "node:zlib";

const here = fileURLToPath(new URL("../", import.meta.url));
const windows = process.platform === "win32";
// As a plugin this command comes without the app, in a folder that every update replaces. Songs and the
// recording analysis then live in the player's own folder; in a checkout everything stays in the checkout.
const checkout = existsSync(path.join(here, "backend/app.py"));
const home = checkout ? here : path.resolve(process.env.FRETFLOW_HOME || path.join(homedir(), "FretFlow"));
const root = checkout ? here : path.join(home, "app");
const state = path.join(home, ".fretflow");
const site = (process.env.FRETFLOW_SITE || "https://www.fretflow.io").replace(/\/+$/, "");
const SOURCE = "https://github.com/Lfrangt/fretflow-ui.git";
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
class Stop extends Error {}
const stop = message => { throw new Stop(message); };

const HELP = `FretFlow: tell your coding agent a song, play it on the fretboard.

  fretflow make "<song>"        Open Claude Code or Codex here and ask for a song
  fretflow setup                Install the offline practice page
  fretflow setup audio          Also install the local recording analysis (several GB)
  fretflow doctor               Show what is ready on this computer

  fretflow new "<title>"        Create a song file        --artist --bpm --meter --key --capo
  fretflow check <song>         Find mistakes and hard fingerings
  fretflow tab <song>           Print the TAB             --tune  --width 100
  fretflow send <song>          Play it on www.fretflow.io    --no-browser
  fretflow open <song>          Play it offline, from this computer    --no-browser
  fretflow list                 List your songs and the examples

  fretflow listen <recording>   Hear chords and notes in a file you have
                                --from 0 --to 60  --split vocals|guitar|none
                                --bpm 92 --offset 1.35 --beats 4   (re-read without analysing again)
  fretflow stop                 Stop the servers this command started

<song> is a name from "list" or a path to a .json file. Add --json to doctor, check and list.
The song format is described in docs/SONG-FILE.md.`;

function onPath(command) {
  return spawnSync(windows ? "where" : "which", [command], { stdio: "ignore" }).status === 0;
}
/** An installed plugin gets the app, and with it the recording analysis, only when someone asks for it. */
function getApp() {
  if (existsSync(path.join(root, "backend/app.py"))) return;
  mkdirSync(home, { recursive: true });
  run("git", ["clone", "--depth", "1", SOURCE, root], { cwd: home });
}
const python = path.join(root, ".venv-audio/bin/python");
const webReady = () => existsSync(path.join(root, "node_modules/next/package.json"));
const vocalModel = () => existsSync(path.join(root, "vendor/demucs/955717e8-8726e21a.th"));
const audioReady = () => existsSync(python) && existsSync(path.join(root, "vendor/ChordMini/checkpoints/2e1d_model_best.pth"));

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit", shell: windows, ...options });
  if (result.error || result.status) stop(`"${command} ${args.join(" ")}" did not finish.`);
}

function setup(part) {
  if (part && part !== "audio") stop(`There is no "${part}" to set up. Use "setup" or "setup audio".`);
  if (checkout) { if (!webReady()) run("npm", ["ci"]); }
  else if (!part) return console.log("Nothing to install: songs open on the website. To read recordings on this computer, add \"audio\".");
  if (part === "audio") {
    if (windows) stop("Recording analysis needs macOS or Linux. On Windows, run FretFlow inside WSL.");
    const missing = ["uv", "ffmpeg", "git"].filter(command => !onPath(command));
    if (missing.length) stop(`Install ${missing.join(" and ")} first${process.platform === "darwin" ? `: brew install ${missing.join(" ")}` : "."}`);
    getApp();
    if (process.platform === "darwin") {
      run("bash", ["scripts/setup.sh"]);
      run("bash", ["scripts/setup-vocals.sh"]);
    } else run("bash", ["scripts/setup-cloud.sh"]);
  }
  console.log(`Ready. Try: ${part ? `${self} listen "song.mp3" --from 0 --to 60` : `${self} open amazing-grace`}`);
}

function doctor(json) {
  const report = {
    node: process.versions.node, web: webReady(), audio: audioReady(), vocalRemoval: vocalModel(),
    ffmpeg: onPath("ffmpeg"), uv: onPath("uv"), agents: ["claude", "codex"].filter(onPath), folder: home
  };
  if (json) return console.log(JSON.stringify(report, null, 2));
  const line = (ok, text, fix) => console.log(`${ok ? "ok     " : "missing"}  ${text}${ok ? "" : `  ->  ${fix}`}`);
  line(true, `Node.js ${report.node}`);
  if (checkout) line(report.web, "Offline practice page (optional)", `${self} setup`);
  line(report.audio, "Recording analysis (optional)", `${self} setup audio`);
  if (report.audio) line(report.vocalRemoval, "Vocal removal (optional)", "npm run setup:vocals");
  line(report.agents.length > 0, `Coding agent${report.agents.length ? `: ${report.agents.join(", ")}` : ""}`, "install Claude Code or Codex");
}

async function songFile(name) {
  if (!name) stop("Which song? Give a name from \"list\" or a path to a .json file.");
  const { findSong, songId } = await import("../lib/song-store.ts");
  const given = path.resolve(process.cwd(), name);
  if (name.endsWith(".json") && existsSync(given)) return given;
  for (const id of [name, songId(name)]) for (const folder of new Set([home, here])) {
    const file = await findSong(folder, id);
    if (file) return file;
  }
  return stop(`There is no song called "${name}". Run "${self} list".`);
}

async function load(name) {
  const { readSong } = await import("../lib/song-store.ts");
  const { compileSong } = await import("../lib/song-file.ts");
  const file = await songFile(name);
  const { data, error } = await readSong(file);
  return { file, ...(error ? { song: null, problems: [{ level: "error", where: "file", message: error }] } : compileSong(data)) };
}

const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`;
function printProblems(problems) {
  for (const { level, where, message } of problems) console.log(`${level}: ${where}: ${message}`);
}

async function check(name, json) {
  const { file, song, problems } = await load(name);
  const summary = song && { bars: song.bars.length, seconds: Math.round(song.beats * 60 / song.bpm), notes: song.tab.length, melodyNotes: song.tab.filter(note => note.melody).length, chords: [...new Set(song.chords.map(chord => chord.label))] };
  if (json) console.log(JSON.stringify({ file, ok: Boolean(song), problems, summary }, null, 2));
  else {
    printProblems(problems);
    console.log(song ? `Playable: ${summary.bars} bars, ${clock(summary.seconds)}, ${summary.chords.length} chords (${summary.chords.join(" ")}), ${summary.notes} notes, ${summary.melodyNotes} of them melody.` : "Not playable yet. Fix the errors above.");
  }
  if (!song) process.exitCode = 1;
}

async function create(title, options) {
  if (!title) stop('Give the song a title: fretflow new "My song"');
  const { songId } = await import("../lib/song-store.ts");
  const id = songId(title) || stop("The title needs at least one letter or number.");
  const file = path.join(home, "songs", `${id}.json`);
  if (existsSync(file)) stop(`${file} already exists. Edit it, or choose another title.`);
  const song = {
    format: "fretflow-song/1", title, artist: options.artist ?? "", bpm: Number(options.bpm ?? 90), meter: options.meter ?? "4/4",
    key: options.key ?? "C major", capo: Number(options.capo ?? 0), basis: "knowledge", notes: "", pattern: "strum",
    sections: [{ name: "Verse", bars: ["C", "G", "Am", "F"] }]
  };
  const { compileSong } = await import("../lib/song-file.ts");
  const error = compileSong(song).problems.find(problem => problem.level === "error");
  if (error) stop(`${error.where}: ${error.message}`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(song, null, 2) + "\n");
  console.log(`Created ${file}\nWrite the song in it, then run: ${self} check ${id}`);
}

const reach = async url => {
  try { return await fetch(url, { signal: AbortSignal.timeout(5000) }); } catch { return null; }
};
const servers = path.join(state, "servers.json");
const readServers = () => { try { return JSON.parse(readFileSync(servers, "utf8")); } catch { return {}; } };

function browse(address) {
  const [command, args] = process.platform === "darwin" ? ["open", [address]] : windows ? ["cmd", ["/c", "start", "", address]] : ["xdg-open", [address]];
  spawn(command, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

/** Opens the song in the classroom on the website. It travels behind the # of the address, which browsers never send to a server. */
async function send(name, browser) {
  const { file, song, problems } = await load(name);
  if (!song) { printProblems(problems); stop("Fix these before sending the song."); }
  const { songTex } = await import("../lib/song-tex.ts");
  const address = `${site}/classroom#song=${deflateRawSync(songTex(song), { level: 9 }).toString("base64url")}&title=${encodeURIComponent(song.title)}`;
  mkdirSync(state, { recursive: true });
  // A page that leads there: a long address does not fit on every system's command line.
  const page = path.join(state, `${path.basename(file, ".json")}.html`);
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><title>FretFlow</title><script>location.replace(${JSON.stringify(address)})</script>\n`);
  if (browser) browse(windows ? page : pathToFileURL(page).href);
  console.log(`${song.title} ${browser ? "opens in the browser" : "is ready"}. If no page appears, open this file: ${page}\nOr this address:\n${address}\nIt is kept under "My practice" in that browser. After a change, send it again.`);
}

/** Starts a server that outlives this command, and waits until it answers. */
async function start(name, command, args, env, ready, seconds) {
  mkdirSync(state, { recursive: true });
  const logFile = path.join(state, `${name}.log`), log = openSync(logFile, "w");
  const child = spawn(command, args, { cwd: root, detached: true, stdio: ["ignore", log, log], env: { ...process.env, ...env }, windowsHide: true });
  let ended = false;
  child.on("error", () => { ended = true; }); child.on("exit", () => { ended = true; });
  child.unref(); closeSync(log);
  writeFileSync(servers, JSON.stringify({ ...readServers(), [name]: child.pid }));
  for (const deadline = Date.now() + seconds * 1000; Date.now() < deadline && !ended; await sleep(500)) if (await ready()) return;
  stop(`The ${name} server did not start. Last lines of .fretflow/${name}.log:\n${readFileSync(logFile, "utf8").trim().split("\n").slice(-12).join("\n")}`);
}

async function open(name, browser) {
  const { file, song, problems } = await load(name);
  if (!song) { printProblems(problems); stop("Fix these before opening the song."); }
  const { findSong } = await import("../lib/song-store.ts");
  const id = path.basename(file, ".json");
  if (!checkout) stop(`That needs a checkout of FretFlow: git clone ${SOURCE}. Or play it on the website: ${self} send ${id}`);
  if (await findSong(root, id) !== file) stop("Only songs in this checkout's songs folder can be opened. Move the file there first.");
  if (!webReady()) stop(`The web app is not installed. Run: ${self} setup`);
  const port = Number(process.env.FRETFLOW_PORT || 3210), base = `http://localhost:${port}`;
  const serves = async () => (await reach(`${base}/api/local-songs/${encodeURIComponent(id)}`))?.status === 200;
  if (!await serves()) {
    if (await reach(base)) stop(`Port ${port} is used by something else. Choose another one with FRETFLOW_PORT.`);
    run(process.execPath, ["scripts/prepare-notation.mjs"], { shell: false });
    await start("web", process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "localhost", "-p", String(port)], { FRETFLOW_LOCAL: "1" }, serves, 90);
  }
  const url = `${base}/?song=${encodeURIComponent(id)}`;
  console.log(`${song.title}: ${url}\nThe page follows the file, so later edits show up by themselves.`);
  if (browser) browse(url);
}

async function listen(recording, options) {
  if (!recording || !statSync(recording, { throwIfNoEntry: false })?.isFile()) stop("Give the path of an audio or video file on this computer. FretFlow does not download songs.");
  const { songId } = await import("../lib/song-store.ts");
  const { evidenceOptions, evidenceText } = await import("../lib/song-evidence.ts");
  let grid;
  try { grid = evidenceOptions(options); } catch (error) { stop(error.message); }
  const number = (name, fallback) => {
    if (options[name] === undefined) return fallback;
    const value = Number(options[name]);
    return Number.isFinite(value) && value >= 0 ? value : stop(`--${name} must be a number.`);
  };
  const from = number("from", 0), to = number("to");
  const split = options.split ?? (vocalModel() ? "vocals" : "none");
  const separation = { vocals: "instrumental", guitar: "guitar", none: "none" }[split] ?? stop("--split must be vocals, guitar or none.");
  const base = songId(path.basename(recording, path.extname(recording))) || "recording";
  // The size and time keep two recordings with the same name apart.
  const { size, mtimeMs } = statSync(recording);
  const file = path.join(state, "heard", `${base}-${split}-${from}-${to ?? "end"}-${size.toString(36)}${Math.round(mtimeMs).toString(36)}.json`);
  if (!existsSync(file)) {
    if (!audioReady()) stop(`Recording analysis is not installed. Run: ${self} setup audio`);
    const port = Number(process.env.FRETFLOW_WORKER_PORT || 8771), api = `http://127.0.0.1:${port}/api`;
    const healthy = async () => (await reach(`${api}/health`))?.ok;
    if (!await healthy()) await start("worker", python, ["-m", "uvicorn", "backend.app:app", "--host", "127.0.0.1", "--port", String(port)], { FRETFLOW_MAX_DURATION: "900" }, healthy, 90);
    const form = new FormData();
    form.append("file", await openAsBlob(recording), path.basename(recording));
    form.append("mode", "both"); form.append("separation", separation); form.append("clip_start", String(from));
    if (to !== undefined) form.append("clip_end", String(to));
    const answer = async response => {
      const body = await response.json().catch(() => ({}));
      return response.ok ? body : stop(typeof body.detail === "string" ? body.detail : `The analysis service answered ${response.status}.`);
    };
    const { id } = await answer(await fetch(`${api}/analyze`, { method: "POST", body: form }));
    let shown = "";
    for (;;) {
      const job = await answer(await fetch(`${api}/jobs/${id}`));
      if (job.stage !== shown) { shown = job.stage; console.error(`${String(job.progress).padStart(3)}%  ${shown}`); }
      if (job.status === "done") {
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, JSON.stringify(job.result));
        break;
      }
      if (job.status === "error" || job.status === "cancelled") stop(job.error || "The analysis was cancelled.");
      await sleep(1000);
    }
  }
  console.log(evidenceText(JSON.parse(readFileSync(file, "utf8")), grid));
  console.log(`Full result: ${path.relative(process.cwd(), file)}`);
}

function stopServers() {
  const running = Object.entries(readServers());
  for (const [name, pid] of running) {
    try { if (windows) spawnSync("taskkill", ["/pid", String(pid), "/t", "/f"], { stdio: "ignore" }); else process.kill(-pid, "SIGTERM"); console.log(`Stopped ${name}.`); }
    catch { console.log(`${name} was not running.`); }
  }
  rmSync(servers, { force: true });
  if (!running.length) console.log("Nothing to stop.");
}

function make(request, options) {
  if (!checkout) stop("Ask your agent for the song directly; the plugin is already part of it.");
  if (!request) stop('Which song? For example: fretflow make "Amazing Grace, slow, fingerstyle"');
  const agent = options.agent ?? ["claude", "codex"].find(onPath);
  if (!["claude", "codex"].includes(agent) || !onPath(agent)) stop("Install Claude Code or Codex first, then run this again.");
  const prompt = `I want to play this on guitar with FretFlow: ${request}. Follow docs/PLAY-A-SONG.md.`;
  const result = spawnSync(agent, [prompt], { cwd: root, stdio: "inherit" });
  process.exitCode = result.status ?? 1;
}

const self = checkout ? "node cli/fretflow.mjs" : `node "${path.join(here, "cli/fretflow.mjs")}"`;
// The shared TypeScript modules load directly; Node's note about that is not for the player.
const warn = process.emitWarning.bind(process);
process.emitWarning = (warning, ...rest) => { if (!/MODULE_TYPELESS|not specified and it doesn't parse/.test([warning, ...rest].map(item => item?.code ?? item).join(" "))) warn(warning, ...rest); };
try {
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 22 || (major === 22 && minor < 18)) stop(`FretFlow needs Node.js 22.18 or newer. This is ${process.versions.node}.`);
  const text = { type: "string" }, flag = { type: "boolean" };
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    help: { ...flag, short: "h" }, json: flag, tune: flag, "no-browser": flag, width: text, agent: text,
    artist: text, bpm: text, meter: text, key: text, capo: text, from: text, to: text, split: text, offset: text, beats: text
  } });
  const [command, ...rest] = positionals, words = rest.join(" ");
  if (values.help || !command || command === "help") console.log(HELP);
  else if (command === "setup") setup(rest[0]);
  else if (command === "doctor") doctor(values.json);
  else if (command === "make") make(words, values);
  else if (command === "new") await create(words, values);
  else if (command === "check") await check(words, values.json);
  else if (command === "tab") {
    const { song, problems } = await load(words);
    if (!song) { printProblems(problems); stop("Fix these before printing the TAB."); }
    const { textTab } = await import("../lib/song-tab.ts");
    console.log(textTab(song, Math.max(40, Number(values.width) || 100), values.tune));
  }
  else if (command === "send") await send(words, !values["no-browser"]);
  else if (command === "open") await open(words, !values["no-browser"]);
  else if (command === "list") {
    const { listSongs } = await import("../lib/song-store.ts");
    const songs = await listSongs(home);
    if (!checkout) songs.push(...(await listSongs(here)).filter(song => !songs.some(own => own.id === song.id)));
    if (values.json) console.log(JSON.stringify(songs, null, 2));
    else for (const song of songs) console.log(`${song.id}${song.example ? "  (example)" : ""}`);
  }
  else if (command === "listen") await listen(words, values);
  else if (command === "stop") stopServers();
  else stop(`There is no "${command}" command. Run "${self} help".`);
} catch (error) {
  if (!(error instanceof Stop) && !String(error.code).startsWith("ERR_PARSE_ARGS")) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
