# Explainer video: doubling GPU ray query performance

The sources of a video that explains the WebGPU BVH work of gkjohnson/three-mesh-bvh#1040 to #1047: four-wide quantized nodes, nearest-first traversal, a branchless node test, cheaper leaves, deferred results, closest point queries in object space, and the experiments that did not hold up.

The video is built from text. The narration is `script.json`. Each of its segments has a diagram, a module in `diagrams/` that draws SVG and times it against the words of the voiceover. The edit is a [HyperFrames](https://www.npmjs.com/package/hyperframes) project that `tools/edit.js` generates, so nothing is timed by hand: change a sentence, and the picture follows the new recording.

- [docs/diagrams.md](docs/diagrams.md): how to write a diagram.
- [docs/facts.md](docs/facts.md): the data structures and the code the diagrams show, checked against the source, and the measurements behind the round numbers of the narration.

## Layout

```
script.json   the narration, one segment at a time, with its section and the cost terms it works on
diagrams/     <segment>.js: the picture of a segment
shared/       explainer.css (the look), components.js (title, agenda, section, cost, captions, mark),
              draw.js (SVG), timeline.js (tweens), bvh2d.js (a real BVH in two dimensions)
tools/        vo.js  edit.js  preview.js  build.js
```

Nothing a tool writes lands in the repository. Audio, generated projects, stills and videos go to the output root, `~/Coding/OpenSource/three-mesh-bvh-explainer` by default; set `BVH_EXPLAINER_OUT` to change it.

## Running it

It needs Node 22, `ffmpeg`, and `whisper-cli` of whisper.cpp with the model `ggml-base.en.bin` in `<output root>/models/` (or at `WHISPER_MODEL`), which times the words of the voiceover.

```sh
cd explainer && npm install

node tools/build.js --draft     # 960 × 540, 10 frames per second: <output root>/out/draft.mp4
node tools/build.js             # 1920 × 1080, 30 frames per second: <output root>/out/final.mp4

node tools/preview.js wide-1 --cues "half as deep|four boxes at once"   # stills of one segment
node shared/bvh2d.js            # checks the 2D BVH against a brute force search
```

| Stage | Input | Output, below the output root |
| --- | --- | --- |
| Voiceover | the `text` of a segment | `audio/<segment>.wav` and `<segment>.words.json`, the start of each word |
| Edit | the script, the diagrams, the word times | `edit/<mode>/<layer>/`, a HyperFrames project |
| Render | the projects | `out/<mode>/picture.mp4`, `captions.mov`, `brand.mov`, `captions.srt` |
| Composite | the layers | `out/draft.mp4` or `out/final.mp4` |

**Layers.** The picture with the voiceover, the captions and the mark in the corner are rendered apart and laid over each other by ffmpeg. The captions and the mark are on a transparent ground. A layer is rendered again only when it changed: other captions or another `brand` in `script.json` leave the picture alone.

**Voiceover.** `tools/vo.js` speaks a segment again only when its text or the voice changed. With `ELEVENLABS_API_KEY` in the environment or in `<output root>/.env` it calls ElevenLabs. Without a key it lists the segments to speak in `audio/todo.json`; a recording made elsewhere is brought in with `node tools/vo.js --import <segment> <file>`. `--say` speaks them with macOS `say`, as a scratch track. `say` in `script.json` maps what is written to how it is pronounced, and `speed` is the tempo the recording is played at.

## script.json

A segment is one stretch of narration and one diagram. It lasts as long as its voiceover plus `pad` (0.5 s), or `duration` if that is longer.

| Field | |
| --- | --- |
| `id` | Names its audio and its diagram, `diagrams/<id>.js`. |
| `text` | The narration, which is also the captions. |
| `diagram` | Another module to draw it, when several segments share one. |
| `section` | Starts a section: a card lists all sections with this one marked, and its name stays at the top left. |
| `cost` | The terms of the cost of a ray to mark at the top right from here on: any of `nodes`, `node`, `tris`, `tri`, `book`. `costCue` is the phrase at which it appears. |
| `title` | `{ kicker, text, sub }`, a full-frame card. |
