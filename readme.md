# 🎬 Local Video Streaming Server

A simple **Node.js (npm-based)** local video streaming application that allows you to:

- 📺 Stream videos directly from your server  
- ⬇️ Download videos from the server  
- 🗂️ Browse all available videos through a simple web UI  

All videos are served from the `videos/` folder.

---

## 🚀 Features

- HTTP video streaming (supports range requests for seeking)
- Direct video download support
- Simple browser-based UI
- Automatically lists all videos inside `videos/`
- Lightweight and easy to run locally
- No database required

---

## 🛠️ Installation
1. Clone the repository
1. Install dependencies:
```bash
npm install
```

---

## ▶️ Running the Server

Start the server:
```bash
node main.js
```

By default, the server runs at:
```
http://localhost:3000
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