import express from "express";
import fs from "fs";
import path from "path";

const app = express();
const PORT = 3000;

const VIDEO_DIR = path.resolve("videos");
app.use("/videos", express.static(path.resolve("videos")));

const mimeMap = {
    ".mp4": "video/mp4",
    ".mkv": "video/x-matroska",
    ".webm": "video/webm",
};

app.get("/video/:name", (req, res) => {
    const videoName = decodeURIComponent(req.params.name);
    const videoPath = path.join(VIDEO_DIR, videoName);

    if (!fs.existsSync(videoPath)) {
        return res.status(404).send("Video not found");
    }

    const ext = path.extname(videoPath);
    const contentType = mimeMap[ext] || "application/octet-stream";

    const stat = fs.statSync(videoPath);
    const fileSize = stat.size;
    const range = req.headers.range;

    if (!range) {
        return res.status(416).send("Range header required");
    }

    const parts = range.replace(/bytes=/, "").split("-");
    const start = Number(parts[0]);
    const end = parts[1] ? Number(parts[1]) : fileSize - 1;

    const chunkSize = end - start + 1;

    res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": chunkSize,
        "Content-Type": contentType,
    });

    fs.createReadStream(videoPath, { start, end }).pipe(res);
});


app.get("/watch/:name", (req, res) => {
    const videoName = encodeURIComponent(req.params.name);

    res.send(`
    <video controls autoplay style="width:100%">
      <source src="/video/${videoName}">
      Your TV does not support video playback.
    </video>
  `);
});


app.get("/", (req, res) => {
    const files = fs.readdirSync(VIDEO_DIR);

    const links = files
        .map((f) => `<li><a href="/watch/${f}">${f}</a></li>`)
        .join("");

    const links2 = files
        .map((f) => `<li><a href="/video/${f}">${f}</a></li>`)
        .join("");

    res.send(`
    <h1>🎬 My Video Server</h1>
    <h2>Watch</h2>
    <ul>${links}</ul>
    <h2>Download</h2>
    <ul>${links2}</ul>
  `);
});


app.listen(PORT, () => {
    console.log(`📺 Video server running at http://localhost:${PORT}`);
});
