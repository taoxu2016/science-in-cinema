# Science in Cinema

A code-driven pipeline for cinematic documentary films: a camera travels through a dark-field
3D world of knowledge, driven by the narration. Pilot: *The Invisible Architects* (the A.M. Turing
Award as a timeline, Edgar F. Codd as the hero stop).

Stack: Remotion 4 + TypeScript + React Three Fiber (`@remotion/three`), DOM/SVG for all text,
Python for asset preparation. Renders on a CPU-only machine; no GPU or desktop app required.

## Workflow

| Step | You edit | Command | Result |
|---|---|---|---|
| 1. Script | `episodes/<name>/script.txt` | `python3 scripts/make_narration.py episodes/data/script.txt public/data` | `words.json`: an estimated time for every word |
| 1b. Narration | `episodes/<name>/voice.json` | same command with `--elevenlabs` (needs `ELEVENLABS_API_KEY` in the environment) | `narration.mp3` and exact word times. Only changed paragraphs are re-recorded |
| 1c. Narration recorded elsewhere | the audio files, in order | `python3 scripts/time_recording.py episodes/data/script.txt public/data part1.mp3 part2.mp3 ...` | The same two files, timed by listening to the recording. Refuses to write if the recording and the script say different things. Pauses shorter than the script's `<break>` lines are lengthened (`--keep-pauses` to leave them) |
| 2. Beats | `src/data/<name>.ts` | | camera stops, captions and labels keyed to phrases of the script |
| 3. Portraits | `credits.md` | `python3 scripts/make_cutout.py <photo> public/portraits <slug> "<Name>" "<source>" --cleared` | cutout, rim and plate layers. `public/portraits` is for cleared photographs (in git); use `public/real` for anything not yet cleared (ignored). Check a card with `node bench/stills.mjs 10 CardCheck 1 bloom 4 0.5 <year>` |
| 4. Look | | `node bench/stills.mjs 700,1440 Pilot 1` | full-size stills of chosen frames |
| 5. Render | | `npm run data:draft` (540p) or `npm run data` (1080p); `pilot:draft` and `pilot` for the overture | one file per beat, joined, sound added once. `npm run beats Data` prints the timed beat sheet |

Nothing in a beat sheet is a frame number. Change the script or the narration and every camera
move, caption and label re-times itself.

## Episode 1, "Where does the data live?": the story film

The current film is in `src/story/`. It is one model on a dark table that changes shape with the story
(rooms joined by doors, then plain tables, then the sealed transaction). The timeline design in
`src/Episode.tsx` and `src/data/` is the earlier approach, kept for reference.

| Step | Command |
|---|---|
| Time the recorded narration | `python3 scripts/time_recording.py episodes/data/script.txt public/story part1.mp3 part2.mp3 part3.mp3` |
| Look at single frames of a scene | `node bench/stills.mjs 120,400 Rooms 1` |
| Render the whole film, check every frame, join, add sound | `node bench/render_story.mjs out/film.mp4 Opening Rooms Tables Debate Test Bank Deal Coda Close` |
| Render part of it | the same command with fewer scene names, in order |
| Thumbnails, drawn by the film's own model | `node bench/thumbs.mjs tap,rooms 1 1` (last argument 0 leaves the headline off) |
| Re-render one scene only | change it, then the same command with `--keep` after deleting `out/<Scene>_1_a.mp4` and `_b.mp4` |

- `public/story/words.json` (word timings) is in git. `public/story/narration.mp3` is not: put the recording there.
- A scene is cue times taken from the narration, a camera, and the state of the model at any moment. `story.ts` lists the nine scenes in order (`opening.ts`, `rooms.ts`, `tables.ts`, `debate.ts`, `test.ts`, `bank.ts` for Bank and Deal, `ending.ts` for Coda and Close); each starts exactly where the one before stops.
- A scene draws all of its own frames. Its first frame can fall a few milliseconds before its cue on the 30 fps grid; it is still drawn by that scene, and the scene before must arrive at exactly the same picture (the opening reads the rooms scene's first state for this).
- The whole film is 7,081 frames (3:56). On 2 cores without a GPU it renders in about 35 minutes at 1080p.
- Fonts: the text uses DM Sans, Crimson Text and Courier 10 Pitch from the machine's installed fonts. Install them before rendering elsewhere.

## Setup

    npm install
    pip install pillow numpy opencv-python rembg onnxruntime requests
    npm run assets        # placeholder portraits for everyone without a real photograph
    npm run studio        # interactive preview

Fonts: DM Sans and Crimson Text must be installed on the render machine (or swap in local `.woff2`).

## Media policy

Audio and video are never committed (`.gitignore`), and neither are real photographs.
A fresh clone therefore has no narration and no portraits, and still works:

- `npm run assets` creates the placeholder portraits and the two stand-in media files (ambient bed, test clip).
- `public/pilot/words.json` (word timings) is in git, so the film is timed correctly without the audio.
- Put the narration at `public/pilot/narration.mp3` to hear it in Studio and get it in the joined file;
  without it the join step reports what it found and writes a silent or ambient-only picture.

## Render cost (2 CPU cores, no GPU, 1080p, 30 fps)

| Look | Per frame | 73 s pilot |
|---|---|---|
| Default: bloom, 4x antialiasing, no depth of field | 0.34 to 0.45 s | about 14 min |
| With depth of field on hero stops (`post: 'auto'`) | 0.83 s on those beats | about 22 min |
| 540p draft | 0.11 to 0.15 s | about 5 min |

Finished beats are kept in `out/<Composition>_<scale>/`; delete one file to re-render just that beat.

## Layout

    episodes/pilot/script.txt   narration, with <break time="0.8s" /> tags
    src/data/                   laureates.ts (dataset), pilot.ts and data.ts (beat sheets: overture, episode 1)
    src/timeline/               words -> beats -> camera pose: pure functions of the frame number
    src/components/             DarkFieldStage, TimelineRail, DioramaCard25D, CameraRig, WorldLabels,
                                HudOverlay, PostFX, HeroMediaLayer, BakedSet, hero/ (one component per hero stop:
                                NavigatorHero, RelationalHero, TransactionHero)
    src/Episode.tsx             wires the layers together
    scripts/                    make_narration.py, time_recording.py, make_cutout.py, fetch_portraits.py, make_assets.py
    bench/                      render_beats.mjs (production render), stills.mjs, benchmarks
    public/                     narration, baked Blender set, generated assets

## Rules the code follows (each one was a bug or a measured cost)

1. Everything visible is a pure function of the frame number. No clocks, no `useFrame` deltas.
2. Words are never textures. All text in the world goes through `WorldLabels` (DOM, anchored to
   3D positions), so type is sharp at every distance.
3. Lines are geometry or screen-space fat lines, never 1 px WebGL hairlines.
4. Antialiasing is on (`msaa: 4`); bloom is restrained (`bloom: 0.5`); depth of field is opt-in.
5. Assets that appear mid-shot hold the frame and force a redraw (`useTex`).
6. Only animate live uniforms on post effects; constructor arguments rebuild the effect.
7. A photograph enters git (`public/portraits/`) only when its row in `credits.md` is complete; until then it lives in `public/real/`, which is ignored.
8. One browser tab per render process. Two tabs in one browser share the software GL context and
   now and then return a frame made of repeated tiles (seen as flashes). `render_story.mjs` splits a
   scene between two single-tab processes instead, and checks every finished frame.

## Status of the content

Three portraits are real (Bachman, Gray, Stonebraker) and Codd's card shows his 1970 paper as a drawn stand-in
(`scripts/make_document_card.py`); the other 77 are placeholders, as are the scratch narration
voice and the opening, Perlis, Dijkstra and ripple visuals. `src/data/laureates.ts` was written
from general knowledge and must be verified against amturing.acm.org.
