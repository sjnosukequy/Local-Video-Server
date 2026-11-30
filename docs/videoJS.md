# Video.js Client Configuration

This project uses TypeScript to configure Video.js. Because browsers cannot execute TypeScript or resolve Node modules directly, we bundle the configuration into a single JavaScript file.

## Build Setup

### Video.js configuration 
The Video.js configuration is written in TypeScript and bundled using esbuild.
Install the bundler:
```bash
npm install -D esbuild
```

Add these scripts to your `package.json` if they are not already present:
```json
"scripts": {
  "build:client": "esbuild utils/videoJS/player.ts --bundle --format=esm --outfile=public/dist/player.js",
  "watch:client": "esbuild utils/videoJS/player.ts --bundle --format=esm --outfile=public/dist/player.js --watch"
}
```

- Use `npm run build:client` for a final production build.
- Use `npm run watch:client` during development to auto-update the JS file when you save the TS file.

## Usage

### 1. Configure the Player (`utils/videoJS/player.ts`)
Import the necessary Video.js components and initialize your player logic here:

Example:
```ts
import '@videojs/html/video/player';
import '@videojs/html/video/compat-skin';

// You can add custom initialization logic here
console.log('Video.js player initialized');
```

### 2. Build the Client

Run the following command to bundle the TypeScript configuration into a single JavaScript file:
```bash
npm run build:client
```

### 3. HTML/EJS Integration
Add a `<video>` element with the `video-js` class and load the bundled script as a module.

```html
<!-- Video Element -->
<video 
  id="my-video" 
  class="video-js" 
  controls 
  preload="auto" 
  width="640" 
  height="264"
>
  <source src="https://vjs.zencdn.net/v/oceans.mp4" type="video/mp4" />
</video>

<!-- Bundled Configuration -->
<script type="module" src="/dist/player.js"></script>
```

### 4. Server Configuration
Ensure Express is serving the `public` folder so the browser can find the bundled file:

```js
app.use(express.static('public'));
```