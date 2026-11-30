import express from "express";
import { execFile } from "node:child_process";
import { readFile, readdir, realpath, stat } from "node:fs/promises";
import { promisify } from "node:util";
import fs from "fs";
import path from "path";
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const run = promisify(execFile);
const CONFIG = await readConfig();

const VIDEO_DIR = path.resolve(CONFIG.VideoDirectory || "videos");
const PORT = CONFIG.Port || 3000;
let VIDEO_VIEW_MODE = "Default"
const FE_INDEX_SETTINGS = {
  enableDownloadUI: CONFIG.EnableDownloadUI || false
}
const FFMPEG_BIN_DIR = CONFIG.FfmpegBinDirectory;
const ALLOW_FE_HOST = CONFIG.AllowFEHost;
const SUBTITLE_SORT_ORDER = CONFIG.SubtitleSortOrder;

if (!FFMPEG_BIN_DIR) {
  throw new Error("FFmpeg binary directory is not configured.");
}

const exeSuffix = process.platform === "win32" ? ".exe" : "";
const FFMPEG = path.resolve(FFMPEG_BIN_DIR, `ffmpeg${exeSuffix}`);
const FFPROBE = path.resolve(FFMPEG_BIN_DIR, `ffprobe${exeSuffix}`);

app.use(express.static("public"));
// app.use("/videos", express.static(VIDEO_DIR));
app.use("/video", express.static(VIDEO_DIR));
app.set("views", "./views");
app.set("view engine", "ejs");

const MEDIA_EXTS = new Set([
  ".mp4", ".mkv", ".webm", ".mp3", ".ogg", ".wav",
]);

const SIDECAR_EXTS = [".vtt", ".srt", ".ass", ".ssa", ".scc"];
const TEXT_CODECS = new Set([
  "ass", "ssa", "subrip", "srt", "webvtt", "mov_text", "text",
]);

async function readConfig() {
  const data = await fs.promises.readFile("config.json", "utf-8");
  return JSON.parse(data);
}

function decideVideoViewMode() {
  const keys = ["EnableVideoJS"]
  const obj = [];
  for (const key of keys) {
    const value = CONFIG[key];
    if (value) {
      obj.push({ key, value });
    }
  }
  if (obj.length > 1) {
    console.warn("Multiple video view modes are enabled. Defaulting to the first one.", obj);
  }
  else if (obj.length === 0) {
    obj.push({ key: "Default", value: true });
  }
  VIDEO_VIEW_MODE = obj[0].key;
}

decideVideoViewMode();

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

function route(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res)).catch(next);
}

function insideVideoDir(absolutePath) {
  const relative = path.relative(VIDEO_DIR, absolutePath);
  return !path.isAbsolute(relative) &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`);
}

async function resolveLibraryPath(name, type) {
  if (typeof name !== "string" || /[:\0]/.test(name)) {
    throw httpError(400, "Invalid media path");
  }

  // Accept old encoded Windows links and new links that use forward slashes.
  const relativeName = name.replaceAll("\\", "/");
  const candidate = path.resolve(VIDEO_DIR, relativeName);
  if (relativeName.startsWith("/") || !insideVideoDir(candidate)) {
    throw httpError(404, "Media path not found");
  }

  try {
    const resolved = await realpath(candidate);
    if (!insideVideoDir(resolved)) {
      throw httpError(404, "Media path not found");
    }

    const info = await stat(resolved);
    if (type === "directory" ? !info.isDirectory() : !info.isFile()) {
      throw httpError(404, "Media path not found");
    }

    return resolved;
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") {
      throw httpError(404, "Media path not found");
    }
    throw error;
  }
}

async function resolveVideo(name) {
  if (!MEDIA_EXTS.has(path.extname(name).toLowerCase())) {
    throw httpError(404, "Video not found");
  }
  return resolveLibraryPath(name, "file");
}

async function findSidecar(videoName) {
  const name = videoName.replaceAll("\\", "/");
  const ext = path.posix.extname(name);
  const base = name.slice(0, -ext.length);

  for (const subtitleExt of SIDECAR_EXTS) {
    try {
      const file = await resolveLibraryPath(`${base}${subtitleExt}`, "file");
      return { file, ext: subtitleExt };
    } catch (error) {
      if (error.status !== 404) throw error;
    }
  }

  return null;
}

function sortSubtitles(subtitles) {
  const order = SUBTITLE_SORT_ORDER.split(',').map(lang => lang.trim());
  return subtitles.sort((a, b) => {
    const indexA = order.indexOf(a.language);
    const indexB = order.indexOf(b.language);
    if (indexA === -1 && indexB === -1) return 0;
    if (indexA === -1) return 1;
    if (indexB === -1) return -1;
    return indexA - indexB;
  });
}

async function probeSubtitles(file) {
  const { stdout } = await run(FFPROBE, [
    "-v", "error",
    "-protocol_whitelist", "file",
    "-select_streams", "s",
    "-show_entries", "stream=index,codec_name:stream_tags=language,title",
    "-of", "json",
    "-i", file,
  ], {
    windowsHide: true,
    timeout: 10_000,
  });

  const subtitles = (JSON.parse(stdout).streams ?? []).map(stream => {
    const language = stream.tags?.language || "und";

    return {
      id: stream.index,
      language,
      label: stream.tags?.title?.trim() ||
        (language === "und"
          ? `Subtitle ${stream.index}`
          : `${language} (track ${stream.index})`),
      codec: stream.codec_name,
      supported: TEXT_CODECS.has(stream.codec_name),
    };
  });
  return sortSubtitles(subtitles);
}

async function convertToVtt(file, streamMap) {
  const { stdout } = await run(FFMPEG, [
    "-nostdin", "-v", "error",
    "-protocol_whitelist", "file",
    "-i", file,
    "-map", streamMap,
    "-c:s", "webvtt",
    "-f", "webvtt", "pipe:1",
  ], {
    windowsHide: true,
    timeout: 60_000,
    maxBuffer: 8 * 1024 * 1024,
  });

  return stdout;
}

function sendVtt(res, vtt) {
  res.set("Cache-Control", "private, no-cache");
  res.type("text/vtt").send(vtt);
}

// ROUTES

function authorizeHost(req, res, next) {
  // 1. Host Verification with Wildcard Support (ALLOW_FE_HOST)
  const requestHost = req.headers.host.split(':')[0];

  // If ALLOW_FE_HOST is NOT '*', then we must check if the host matches
  if (ALLOW_FE_HOST !== '*') {
    const allowedList = ALLOW_FE_HOST.split(',');

    const isAuthorized = allowedList.some(pattern => {
      const trimmed = pattern.trim();

      // 1. Convert the user-friendly '*' to a Regex-friendly '.*'
      // We escape dots '.' because in Regex a dot means 'any character'
      // We then replace the escaped dot-asterisk '\*\*' with '.*'
      const regexString = trimmed
        .replace(/\./g, '\\.') // Escape actual dots
        .replace(/\*/g, '.*'); // Replace * with regex wildcard

      // 2. Create a Regular Expression
      // ^ means start of string, $ means end of string
      const regex = new RegExp(`^${regexString}$`, 'i'); // 'i' makes it case-insensitive

      return regex.test(requestHost);
    });

    if (!isAuthorized) {
      return res.status(403).send('Forbidden: Unauthorized Host');
    }
  }
  next();
}

app.use(authorizeHost);

app.get('/scripts/:filename', (req, res) => {
  // Path Traversal Security
  // path.basename removes any directory paths (e.g., "../../etc/passwd" becomes "passwd")
  const filename = req.params.filename;
  const safeFilename = path.basename(filename);
  const filePath = path.join(__dirname, 'scripts', safeFilename);

  // 3. Send File
  res.sendFile(filePath, (err) => {
    if (err) {
      res.status(404).send('Script not found');
    }
  });
});

app.get("/api/videos/:name/subtitles", route(async (req, res) => {
  const file = await resolveVideo(req.params.name);
  res.json(await probeSubtitles(file));
}));

// Register this before the :trackId route.
app.get("/api/videos/:name/subtitles/sidecar", route(async (req, res) => {
  const { name } = req.params;
  await resolveVideo(name);

  const sidecar = await findSidecar(name);
  if (!sidecar) throw httpError(404, "No sidecar subtitle found");

  const vtt = sidecar.ext === ".vtt"
    ? await readFile(sidecar.file, "utf8")
    : await convertToVtt(sidecar.file, "0:s:0");

  sendVtt(res, vtt);
}));

app.get("/api/videos/:name/subtitles/:trackId", route(async (req, res) => {
  const { name, trackId } = req.params;
  if (!/^\d+$/.test(trackId)) throw httpError(400, "Invalid subtitle track ID");

  const file = await resolveVideo(name);
  const tracks = await probeSubtitles(file);
  const track = tracks.find(item => item.id === Number(trackId));

  if (!track) throw httpError(404, "Subtitle track not found");
  if (!track.supported) {
    throw httpError(415, "This subtitle codec cannot be converted to WebVTT");
  }

  sendVtt(res, await convertToVtt(file, `0:${track.id}`));
}));


app.get("/download/:name", async (req, res) => {
  const file = await resolveLibraryPath(req.params.name, "file");
  res.download(file, path.basename(file));
});

app.get("/watch/:name", async (req, res) => {
  // Express already decoded :name.
  const name = req.params.name.replaceAll("\\", "/");
  await resolveVideo(name);

  const sidecar = await findSidecar(name);
  const subtitlesApiUrl = `/api/videos/${encodeURIComponent(name)}/subtitles`;

  const options = {
    videoName: name.split("/").map(encodeURIComponent).join("/"),
    subtitleUrl: sidecar ? `${subtitlesApiUrl}/sidecar` : null,
    subtitlesApiUrl,
  }

  switch (VIDEO_VIEW_MODE) {
    case "EnableVideoJS":
      // Any specific logic for VideoJS can go here
      res.render("videoJS", options);
      break;
    default:
      res.render("video", options);
      break;
  }
});


app.get("/", route(async (req, res) => {
  const directory = await resolveLibraryPath(req.query.dir ?? "", "directory");
  const relativeDir = path.relative(VIDEO_DIR, directory).split(path.sep).join("/");
  const files = await readdir(directory, { withFileTypes: true });
  const videoLinks = [];
  const downloadLinks = [];

  for (const file of files) {
    const name = path.posix.join(relativeDir, file.name);
    const encodedName = encodeURIComponent(name);

    if (file.isDirectory()) {
      videoLinks.push({ href: `/?dir=${encodedName}`, label: `${file.name}/`, valid: true });
      continue;
    }

    if (!file.isFile()) continue;

    if (MEDIA_EXTS.has(path.extname(file.name).toLowerCase())) {
      videoLinks.push({ href: `/watch/${encodedName}`, label: file.name, valid: true });
    }

    if (FE_INDEX_SETTINGS.enableDownloadUI) {
      downloadLinks.push({ href: `/download/${encodedName}`, label: file.name });
    }
  }

  if (relativeDir) {
    const parent = path.posix.dirname(relativeDir);
    videoLinks.unshift({
      href: parent === "." ? "/" : `/?dir=${encodeURIComponent(parent)}`,
      label: "../",
      valid: true,
    });
  }

  res.render("index", { videoLinks, downloadLinks, FE_INDEX_SETTINGS });
}));

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  const status = error.status ?? 500;
  if (status >= 500) console.error(error);
  const message = status >= 500 ? "Could not process the request" : error.message;

  if (req.path.startsWith("/api/")) {
    return res.status(status).json({ error: message });
  }
  res.status(status).send(message);
});

app.listen(PORT, () => {
  console.log(`📺 Video server running at http://localhost:${PORT}`);
});
