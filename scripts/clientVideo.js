const video = document.querySelector("#movie");

async function registerEmbeddedSubtitles() {
    if (video.querySelector("track")) return;

    const api = video.dataset.subtitlesApi;
    const response = await fetch(api);
    if (!response.ok) {
        throw new Error(`Could not list subtitles (${response.status})`);
    }

    const tracks = await response.json();
    for (const track of tracks) {
        if (!track.supported) continue;

        const element = document.createElement("track");
        element.kind = "subtitles";
        element.label = track.label;
        element.srclang = track.language;
        element.src = `${api}/${track.id}`;
        element.track.mode = "disabled";

        element.addEventListener("error", () => {
            console.warn(`Could not load subtitles: ${track.label}`);
        });

        video.append(element);
    }
}

registerEmbeddedSubtitles().catch(console.warn);