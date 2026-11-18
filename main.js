import express from "express";
import fs from "fs";
import path from "path";
import { convert } from "subtitle-converter";

const app = express();
const CONFIG = await readConfig();

const VIDEO_DIR = path.resolve(CONFIG.VideoDirectory || "videos");
const PORT = CONFIG.Port || 3000;

app.use(express.static("public"));
// app.use("/videos", express.static(VIDEO_DIR));
app.use("/video", express.static(VIDEO_DIR));
app.set("views", "./views");
app.set("view engine", "ejs");

const mimeMap = {
  ".mp4": "video/mp4",
  ".mkv": "video/x-matroska",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
};

const subtitleExts = ["vtt", "dfxp", "scc", "srt", "ttml", "ssa", "ass"];

async function readConfig() {
  const data = await fs.promises.readFile("config.json", "utf-8");
  return JSON.parse(data);
}

/**
 * Checks whether a subtitle file exists for a video.
 * Example:
 *   movie.mp4 -> movie.vtt
 */
function getSubtitleForVideo(videoName) {
  const nameArray = videoName.split(".");
  if (nameArray.length < 2) return null;

  for (const ext of subtitleExts) {
    const copyArray = [...nameArray];
    copyArray[copyArray.length - 1] = ext;
    const subtitleName = copyArray.join(".");
    const subtitlePath = path.join(VIDEO_DIR, subtitleName);
    const isExistingSubtitle = fs.existsSync(subtitlePath);

    if (isExistingSubtitle && subtitlePath) {
      if (ext === "vtt") return subtitleName;
      console.log(`Found subtitle ${subtitleName} for video ${videoName}, converting to VTT...`);
      console.log(`Found subtitle file: ${subtitlePath}`);


      // Convert to VTT if not already in that format
      try {
        const subtitleText = fs.readFileSync(subtitlePath, "utf-8");
        const outputExtension = ".vtt"; // conversion is based on output file extension
        const options = {
          removeTextFormatting: true,
          timecodeOverlapLimiter : true,
          combineOverlapping : true
        };
        const { subtitle, status } = convert(
          subtitleText,
          outputExtension,
          options,
        );
        console.log(status);
        if (status.success) {
          copyArray[copyArray.length - 1] = "vtt";
          const vttName = copyArray.join(".");
          const outputPath = path.join(VIDEO_DIR, vttName);
          fs.writeFileSync(outputPath, subtitle, "utf-8");
          fs.unlinkSync(subtitlePath); // remove original subtitle file after conversion
          console.log(`Converted ${subtitleName} to ${vttName}`);
          return vttName;
        }
      } catch (e) {
        console.error(`Error converting subtitle ${subtitleName}:`, e);
      }
    }
  }

  return null;
}

// app.get("/video/:name", (req, res) => {
//   const videoName = decodeURIComponent(req.params.name);
//   const videoPath = path.join(VIDEO_DIR, videoName);

//   if (!fs.existsSync(videoPath)) {
//     return res.status(404).send("Video not found");
//   }

//   const ext = path.extname(videoPath);
//   const contentType = mimeMap[ext] || "application/octet-stream";

//   const stat = fs.statSync(videoPath);
//   const fileSize = stat.size;
//   const range = req.headers.range;

//   if (!range) {
//     return res.status(416).send("Range header required");
//   }

//   const parts = range.replace(/bytes=/, "").split("-");
//   const start = Number(parts[0]);
//   const end = parts[1] ? Number(parts[1]) : fileSize - 1;

//   const chunkSize = end - start + 1;

//   res.writeHead(206, {
//     "Content-Range": `bytes ${start}-${end}/${fileSize}`,
//     "Accept-Ranges": "bytes",
//     "Content-Length": chunkSize,
//     "Content-Type": contentType,
//   });

//   fs.createReadStream(videoPath, { start, end }).pipe(res);
// });

app.get("/download/:name", (req, res) => {
  const videoName = decodeURIComponent(req.params.name);
  const videoPath = path.join(VIDEO_DIR, videoName);
  if (fs.existsSync(videoPath)) {
    res.download(videoPath, videoName);
  }
});

app.get("/watch/:name", (req, res) => {
  const videoName = encodeURIComponent(req.params.name);
  const tempSubtitleName = getSubtitleForVideo(req.params.name);
  const subtitleName = tempSubtitleName
    ? encodeURIComponent(tempSubtitleName)
    : null;
  res.render("video", { videoName, subtitleName });
});



app.get("/", (req, res) => {
  const requestedDir = req.query.dir ? decodeURIComponent(req.query.dir) : "";
  const currentPath = path.join(VIDEO_DIR, requestedDir);
  const isSubdir = requestedDir && requestedDir != ".";

  if (!fs.existsSync(currentPath) || !fs.statSync(currentPath).isDirectory()) {
    return res.status(404).send("Directory not found");
  }

  const files = fs.readdirSync(currentPath, {
    withFileTypes: true,
  });

  const videoLinks = files.map((f) => {
    if (f.isFile() && mimeMap[path.extname(f.name)])
      return {
        href: `/watch/${encodeURIComponent(path.join(requestedDir, f.name))}`,
        label: f.name,
        valid: true,
      };
    else if (f.isDirectory())
      return {
        href: `/?dir=${encodeURIComponent(path.join(requestedDir, f.name))}`,
        label: f.name + "/",
        valid: true,
      };
    else
      return {
        href: "#",
        label: f.name,
        valid: false,
      };
  }).filter((f) => f.valid);

  if (isSubdir) {
    const parentDir = path.dirname(requestedDir);
    videoLinks.unshift({
      href: parentDir !== "." ? `/?dir=${encodeURIComponent(parentDir)}` : "/",
      label: "../",
      valid: true,
    });
  }

  const downloadLinks = files
    .filter((f) => f.isFile())
    .map((f) => ({
      href: `/download/${encodeURIComponent(path.join(requestedDir, f.name))}`,
      label: f.name,
    }));

  res.render("index", { videoLinks, downloadLinks });
});

app.listen(PORT, () => {
  console.log(`📺 Video server running at http://localhost:${PORT}`);
});
