# 🎬 Local Video Streaming Server

A simple **Node.js (npm-based)** local video streaming application that allows you to:

- 📺 Stream videos directly from your server  
- ⬇️ Download videos from the server  
- 🗂️ Browse all available videos through a simple web UI  

All videos are served from the `videos/` folder.


## 🚀 Features

- HTTP video streaming (supports range requests for seeking)
- Direct video download support
- Simple browser-based UI
- Automatically lists all videos inside `videos/`
- Lightweight and easy to run locally
- No database required
- Toggles/Configuration options for the server `config.json`


## 🛠️ Installation
1. Clone the repository
1. Install dependencies:
```bash
npm install
```


## ▶️ Running the Server

Start the server:
```bash
node main.js
```

By default, the server runs at:
```
http://localhost
```

---
## 🎥 Adding Videos

Place your video files inside the videos/ folder:

```
videos/
├── movie1.mp4
├── tutorial.webm
└── sample.mkv
```

After adding videos, refresh the browser — `restart the server`. They will appear in the UI.

## FFmpeg

The server relies on FFmpeg for video processing tasks. Ensure that the `FfmpegBinDirectory` in `config.json` points to the correct location of the FFmpeg binaries for your system.

For windows, download FFmpeg essentials build from the [official FFmpeg website](https://www.gyan.dev/ffmpeg/builds/) and place the binaries in the directory specified by `FfmpegBinDirectory` in `config.json`. 

***Or use the provided `ffmpegWin.7z` archive and extract it to the specified directory.***

For Linux and macOS, has not been explicitly tested, but you can download the appropriate FFmpeg build from the [official FFmpeg website](https://ffmpeg.org/download.html) and place the binaries in the directory specified by `FfmpegBinDirectory` in `config.json`.

## ⚙️ Toggles/Configuration Options

The server can be configured using the `config.json` file. Here are the available options:

- `Port`: The port on which the server will run (default: 80)
- `VideoDirectory`: The directory where your videos are stored
- `FfmpegBinDirectory`: The directory containing the FFmpeg binaries
- `EnableDownloadUI`: Enable or disable video download section on the UI
- `EnableVideoJS`: Enable or disable the Video.js player
- `AllowFEHost`: Comma-separated list of allowed front-end hosts (supports wildcards, e.g., `[localhost, 192.168.*.*]`)
- `SubtitleSortOrder`: Comma-separated list of preferred sorting subtitle languages (e.g., `"vie, eng"`)


## Development Note

### Video.js Client Configuration
[See Video.js Client Configuration](docs/videoJS.md)