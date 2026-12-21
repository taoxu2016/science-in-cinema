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
| 1c. Narration recorded elsewhere | the audio files, in order | `python3 scripts/time_recording.py episodes/data/script.txt public/data part1.mp3 part2.mp3 ...` | The same two files, timed by listening to the recording. Refuses to write if the recording and the script say different things. Pauses shorter than the script's `<break>` lines are lengthened (`--keep-pauses` to leave them; `--pause-from-silence`, used from Spark Episode 4 on, measures each recorded pause from its silence, so it comes out at its scripted length) |
| 2. Beats | `src/data/<name>.ts` | | camera stops, captions and labels keyed to phrases of the script |
| 3. Portraits | `credits.md` | `python3 scripts/make_cutout.py <photo> public/portraits <slug> "<Name>" "<source>" --cleared` | cutout, rim and plate layers. `public/portraits` is for cleared photographs and `public/real` for anything not yet cleared; neither is in git. Check a card with `node bench/stills.mjs 10 CardCheck 1 bloom 4 0.5 <year>` |
| 4. Look | | `node bench/stills.mjs 700,1440 Pilot 1` | full-size stills of chosen frames |
| 5. Render | | `npm run data:draft` (540p) or `npm run data` (1080p); `pilot:draft` and `pilot` for the overture | one file per beat, joined, sound added once. `npm run beats Data` prints the timed beat sheet |

Nothing in a beat sheet is a frame number. Change the script or the narration and every camera
move, caption and label re-times itself.

## The story films (the current format)

One model on a dark table that changes shape with the story, the picture doing exactly what the narration
says. The timeline design in `src/Episode.tsx` and `src/data/` is the earlier approach, kept for reference.

The code is in two parts:

| Part | Where | What it is |
|---|---|---|
| The engine, shared by every film | `src/story/` | `kit.ts` (cue lookup, easing, boom camera), `model.ts` (what the model can be made of), `ModelScene.tsx` (draws it), `Story.tsx` (camera, text layer), `Thumb.tsx`, `film.ts` (what a film is) |
| One folder per film | `src/films/<id>/` | its scenes as plain numbers, its cue times, its thumbnails, and `film.ts`, which lists the scenes in order |
| The list of films | `src/films/index.ts` | one line per film |

| Film | id | Scenes | Script | Word timings and narration |
|---|---|---|---|---|
| Episode 1, "Where does the data live?" | `data` | `src/films/data/` | `episodes/data/script.txt` | `public/story/` (`public/data/` belongs to the earlier timeline draft) |
| Episode 2, "How do you make a computer faster?" (all eight scenes: Opening, Bench, Wall, Count, Case, Line, Test, Close) | `faster` | `src/films/faster/` | `episodes/faster/script.txt` | `public/faster/` |
| Episode 3, "The Better Method" (nine scenes; 5:10; render with `node bench/render_story.mjs method out/method.mp4`; thumbnails with `node bench/thumbs.mjs method`) | `method` | `src/films/method/` | `episodes/method/script.txt` | `public/method/` |

Every command takes the film's id. Compositions are named `<film>-<Scene>`, for example `data-Rooms`.

| Step | Command |
|---|---|
| Time the recorded narration | `python3 scripts/time_recording.py episodes/data/script.txt public/story part1.mp3 part2.mp3 part3.mp3` |
| Look at single frames of a scene | `node bench/stills.mjs 120,400 data-Rooms 1` |
| Render the whole film, check every frame, join, add sound | `node bench/render_story.mjs data out/film.mp4` |
| Render part of it | `node bench/render_story.mjs data out/part.mp4 Rooms Tables` (scene names, in order) |
| Thumbnails, drawn by the film's own model | `node bench/thumbs.mjs data tap,rooms 1 1` (last argument 0 leaves the headline off) |
| Re-render one scene only | change it, then the render command with `--keep` after deleting `out/data-<Scene>_1_a.mp4` and `_b.mp4` |
| Check that a film has not changed | `node bench/same.mjs draw out/ref data` before a change to shared code, `node bench/same.mjs draw out/now data` after it, then `node bench/same.mjs compare out/ref out/now`. Without the real portraits, draw both sides with stand-ins: `python3 scripts/standin_portraits.py make` first, `remove` after |
| Check that every scene starts on the picture the last one ends on | `node bench/joins.mjs faster` (compares the model and the camera at each boundary; no browser needed) |

- Word timings (`words.json`) are in git. The narration (`narration.mp3`, same folder) is not: put the recording there.
- A scene is cue times taken from the narration, a camera, and the state of the model at any moment. A film's `film.ts` lists its scenes in order; each starts exactly where the one before stops. Episode 1 has nine (`opening.ts`, `rooms.ts`, `tables.ts`, `debate.ts`, `test.ts`, `bank.ts` for Bank and Deal, `ending.ts` for Coda and Close).
- A scene draws all of its own frames. Its first frame can fall a few milliseconds before its cue on the 30 fps grid; it is still drawn by that scene, and the scene before must arrive at exactly the same picture (the opening reads the rooms scene's first state for this).
- Episode 1 is 7,081 frames (3:56). On 2 cores without a GPU it renders in about 35 minutes at 1080p.
- Fonts: the text uses DM Sans, Crimson Text and Courier 10 Pitch from the machine's installed fonts. Install them before rendering elsewhere. DM Mono (code in the Spark tutorials' notebook) ships in `public/fonts/` with its licence (`OFL.txt`) and is loaded before any frame is drawn.
- Episode 2's workshop (cards, drawers with their lists of steps, the bench, the tangle of wires) is drawn by the shared `ModelScene.tsx` from optional parts of `ModelState`; `src/films/faster/workshop.ts` holds where things stand.
- Episode 2 is one workshop rebuilt scene by scene, and each scene starts from the one before it: `wallState` calls `benchState`, `countState` calls `wallState`, and so on to `closeState`. A scene tells the one before what to put away through a small `rest` argument (`{calm}`, `{away}`, `{clear}`). The later parts of the model (a covered stretch of lane, station mats on a bench, a chip, a phone, step marks on a card, a count on a drawer front) are optional parts of `ModelState` too.
- Episode 3's row (cards standing upright, the tiles their checks leave, the light that is the machine) is drawn by the shared `ModelScene.tsx` from two more optional parts of `ModelState`, `uprights` and `tiles`. `src/films/method/row.ts` holds the film's cards and runs the methods for real on them: every tile on screen is a check the method actually made (`obvious()` for the triangle, `split()` for Hoare's strip). The cards' heights and first order are chosen there, with the reasons. As in episode 2, each scene starts from the last picture of the one before: `splitState` calls `triangleState` at its end, `sixpenceState` calls `splitState`, and so on down the film. Past 64 cards the film stops drawing tiles and draws areas at the same tile size (`count.ts`): the triangle runs out of the picture, and the strip is as deep as the split's mean number of checks on one card (`perCard`). To pull the camera further back than its far limit, that scene draws the table smaller instead (`FAR`). A flat strip that lies behind the middle of the table is drawn before the table's pool of light, which then dulls it; `race.ts` keeps its lanes in front of the middle for that reason. `tower.ts` tries every way of dealing the cards into two lines for real (`lines`, `equalWays`): one tile a way, and the ways that come out equal are found, not placed. Its far view stands two photographs under a camera that looks down on them, and draws each taller by as much as that would squash it. The film runs a few seconds past its narration, for a last card (`close.ts`); `bench/render_story.mjs` pads the sound with silence to the picture's length, which changes nothing for a film that ends with its narration. Its opening was built last: it has no scene before it and must end on the first picture of scene 2, so `openingState` starts from `triangleState` at its start and adds only things that have left by then.
- The Spark tutorials (`src/films/spark01/` on) show code beside the model: a notebook pinned to the screen on the left (text style `notebook`, `TextView.screen`), the model framed on the right. The cells are the code that ran, read from `public/<id>/ui.json`. The Spark UI close-up is drawn in the channel's dark (text style `sparkui`, `src/story/SparkUi.tsx`) from the same file: every word and figure is the saved run's. Render Episode 1 (all eight scenes, 5:55) with `node bench/render_story.mjs spark01 out/spark01.mp4` (scene names after it render only those; about 45 minutes on 2 cores); `node bench/meet.mjs spark01` checks that every scene starts on the picture the one before ends on. Its three thumbnails: `node bench/thumbs.mjs spark01` (write, lazy, trips). Episode 2 (`src/films/spark02/`, all nine scenes, 6:23): `node bench/render_story.mjs spark02 out/spark02.mp4` renders it (about 45 minutes on 2 cores; scene names after it render only those, and they must be consecutive), and `node bench/meet.mjs spark02` checks every join. Its three thumbnails: `node bench/thumbs.mjs spark02` (twojobs, skipped, udf). Its Proof draws the count's second job as the UI's DAG Visualization does, from the run's event log: `python3 demos/spark/ep02_dag.py` (after `ep02_checks.py`) saves that picture into `public/spark02/ui.json`. Two starts on Episode 1's last picture, computed from Episode 1's own last scene (`EP1_END` in `spark02/stage.ts`). Stages was built first, so its first picture is written into `stage.ts` as `driverEndSpark`, `driverEndCells`, `driverEndTexts` and `WIDE_VIEW`, and Driver arrives at it exactly. Episode 3 (`src/films/spark03/`, partitions; all nine scenes, 6:58): `node bench/render_story.mjs spark03 out/spark03.mp4` renders it (about 47 minutes on 2 cores; scene names after it render only those, and they must be consecutive), and `node bench/meet.mjs spark03` checks every join. Its three thumbnails: `node bench/thumbs.mjs spark03` (four, folders, aqe). Its Proof wraps the Jobs list's long descriptions (`SparkUiView.list.wrap`) and draws two query pages side by side with smaller step names (`SparkUiQuery.compact`); its Next pulls out each executor's disk tray, with the shuffle files the first stage wrote there in amber. Files and Merge draw thousands of small things (2,000 folders and their 8,000 files, 250 pieces, 200 shuffle partitions) with the kit's `FieldView` (`SparkState.fields`), which has instanced meshes of its own: the pen that draws every other line holds 9,000 boxes a frame. Four starts on Episode 2's last picture, computed from Episode 2's own scene Next (`EP2_END` in `spark03/stage.ts`). Pieces was built first, so its first picture is written into `stage.ts` as `guessesEndSpark`, `guessesEndTexts` and `GUESSES_END_VIEW`, and Guesses arrives at it exactly. Episode 4 (`src/films/spark04/`, the shuffle; all nine scenes, 6:43): `node bench/render_story.mjs spark04 out/spark04.mp4` renders it (about 60 minutes on 2 cores; scene names after it render only those, and they must be consecutive), and `node bench/meet.mjs spark04` checks every join. Its three thumbnails: `node bench/thumbs.mjs spark04` (cost, files, rerun). Each executor's tray holds three files for each map task that ran there (data, index and checksum), and a data file opens on the table as a row of its 200 segments, each as long as its compressed bytes and holding the run's own stores, with its index as a comb of 201 ticks and its checksum as 200 marks: film-local builders in `spark04/shuffle.ts`, on the kit's `SheetView` and `FieldView`, from the files the demo read off the executors' disks (`public/spark04/ui.json`, `files.outputs`). Inside was built first, so its first picture is written into `spark04/stage.ts` as `streamEndSpark`, `streamEndTexts` and `TRAYS_VIEW`, and Stream arrives at it exactly. Trays starts on Episode 3's last picture, computed from Episode 3's own scene Next (`EP3_END`). Stream replays the run's write of the totals (`MAP_TASKS`, `MAP_AT`, `REDUCE_TASK` in `spark04/stage.ts`, from `ui.json` `totals`), and Pull its read: one task, after adaptive query execution made the 200 partitions one, reading two files from its own executor's disk and fetching two over the network. Cost draws the shuffles' bytes on the pane as squares whose areas are the bytes (the totals' 169,804 B against every receipt's 36,056,743 B, from `ui.json` `crossing` and `wholeFiles`), and 2025's own files cut into their columns as Parquet stores them, from `public/spark04/columns.json`. Dies replays the run's second collect (its first stage skipped), the count, show and write and a collect through Spark Connect (each shuffling again), the executor killed between two collects and the third collect, which remakes only its two map outputs (`ui.json` `deathBetween`, `secondAction`, `connect`), and the machine that went silent (`deathSilent`); after its end, under Proof's UI, it puts the table back as the collects left it. Proof shows the totals' write from its Exchange up, the Executors tab with the killed executor's loss reason, and the job pages of the third collect and of the write killed while its second stage read (`deathDuring`). Rule draws the opened files at 0.6 of their size as a table of their own (a second `SparkState` with `origin` and `scale`), so that the four rows fit beside the rule's lines; Next stands Episode 0's directory card beside the table and broadcasts it to both executors (the kit's `broadcast`). Episode 5 (`src/films/spark05/`, joins; all ten scenes, 5:54): `node bench/render_story.mjs spark05 out/spark05.mp4` renders it (about 55 minutes on 2 cores; scene names after it render only those, and they must be consecutive; `--keep` keeps any scene already rendered), and `node bench/meet.mjs spark05` checks every join. Its three thumbnails: `node bench/thumbs.mjs spark05` (sizes, slow, switch). Where each drawn run's tasks stand and where their files lie is `spark05/places.ts`; the receipts' four tasks, as Twice and Known draw them, `spark05/mapstage.ts`, where a task that waited for a core hovers above it until it is free (`wait`) and the rows a task added up thin to its partial totals (`thin`). Hint and Kept replay the hint's run, the left join that keeps every store, and the same join to the totals added up first, each as the run placed it (`drawnRun` in `spark05/run.ts`). Late replays the database's join as the run placed it, every task in its own order (`spark05/run.ts`, from `public/spark05/ui.json`, which stops the build if the run disagrees with the drawing). Its film-local parts are in `spark05/parts.ts`: a gauge on the pane with the 10 MB limit as a level and each estimate at its size on a linear scale, the sort-merge plan as 200 dashed boxes for each table (a `FieldView`), Episode 0's broadcast line, the database as a steel case round the card, and shuffle files drawn by their bytes as stacks of Episode 4's sheets (one sheet for every 42,451 bytes). Late's first picture, Unknown's last, is written into `spark05/stage.ts` as `unknownEndSpark`, `unknownEndCells`, `unknownEndTexts` and `UNKNOWN_END_VIEW`, and Unknown must arrive at it exactly; Twice starts on Episode 4's last picture, computed from Episode 4's own scene Next (`EP4_END`). Proof draws query 29's graph with the join's two inputs side by side, each running into the join on a slanting edge (`SparkUiQuery.branch`), query 30's Plan Details, the plan's text in DM Mono with its indents and a faint rule for each stretch left out (`SparkUiView.details`), and the Jobs list with a faint rule for the rows left out above a row (`gap`); each is drawn only when a film asks for it. Rule's lines stand where the notebook stood, as in Episode 4; Next draws 2025's receipts of each store as a band of 2,000 bars on the pane, and the store supposed to have far more as one dashed bar running off it. A notebook cell can show what it printed (`NotebookCell.printed`): its lines in DM Mono under the code, wrapped at the cell's width as a notebook wraps output, never reworded.
- A portrait the usual background remover gets wrong can be cut out with another model: `--model=isnet-general-use` or `--model=u2net` on `scripts/make_cutout.py`.
- A drawn title page stands in where there is no usable photograph or where the subject is a paper: `python3 scripts/make_document_card.py public/portraits <slug> "<name>"`, with the citation in `CARDS` at the top of that script.

### Adding a film

1. `episodes/<id>/script.txt`: the locked narration. Time the recording into `public/<id>/` with `scripts/time_recording.py`.
2. `src/films/<id>/`: one file per scene (cue times from `cueTime(words, phrase)`, a camera, a state), and a `film.ts` like episode 1's that exports the film: its id, `media: '<id>'`, its `times` and its `scenes`.
3. One line in `src/films/index.ts`.
4. New things for the model to be made of go into the shared `src/story/model.ts` and `ModelScene.tsx`, as optional parts, so earlier films are untouched. Prove it: `bench/same.mjs` compares the model and camera at every frame of a film, and stills of every scene pixel for pixel. Draw the reference before touching shared code, on the same machine.

## Setup

    npm install
    pip install pillow numpy opencv-python rembg onnxruntime requests
    npm run assets        # placeholder portraits for everyone without a real photograph
    npm run studio        # interactive preview

Fonts: DM Sans and Crimson Text must be installed on the render machine (or swap in local `.woff2`).

## Media policy

Audio and video are never committed (`.gitignore`), and neither are real photographs (rule 7 below).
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
    scripts/                    make_narration.py, time_recording.py, cut_labels.py (cut words read aloud by mistake, such as section names), make_cutout.py, fetch_portraits.py, make_assets.py, standin_portraits.py
    demos/spark/                Spark series demos on invented data (common.py; epNN_checks.py; ep01_csv.py, the CSV cell Episode 1's scene Fix shows), run before each episode's script: `pip install pyspark`, then `python3 -I demos/spark/ep01_checks.py`. Episode 2's `ep02_checks.py` also needs `pip install pyarrow` (without it a Python UDF silently takes Spark's older row-by-row path), and starts Spark's standalone cluster manager on the machine itself (a master and two workers, stopped when it ends). Episode 3's `ep03_checks.py` (partitions; about 15 minutes) does the same, writes `public/spark03/ui.json` and keeps its event log in `out/spark-events-ep03` (not in git); then `ep03_pieces.py` (about a minute) asks Spark which file went into which piece for all ten years, checks that against `ui.json`, and writes `public/spark03/pieces.json`; then `ep03_folders.py` (a second, no Spark) reads the by-store copy `ep03_checks.py` left in `out/demo-data/ep03_by_store` (each folder's four files and their sizes, the order the write filled the folders and the order the listing job listed them), checks it against `ui.json`, and writes `public/spark03/folders.json`. Since 17 December 2026 `common.py` writes the archive as `receipts_by_year_v2`, where every year holds all 2,000 stores (the first archive had only 200 a year). Episodes 1 and 2's demos pass `receipts(spark, first=True)` and keep the first archive, so each still reproduces its own film. Episode 4's `ep04_checks.py` (the shuffle; about 15 minutes; also `pip install "pyspark[connect]" lz4`) starts the same cluster with a local folder for each worker (`out/ep04-disk/w1`, `w2`). A first short application keeps Spark's defaults, to show that executors sharing a machine read each other's shuffle files straight from the disk. The main one turns `spark.shuffle.readHostLocalDisk` off, so the two executors fetch each other's files over the network as two machines would. It copies the shuffle files the moment each action returns (`out/ep04-kept`, not in git), reads their index files and decodes their data files, kills executors with SIGKILL between two actions and during a second stage (repeated), freezes a worker and its executor with SIGSTOP as a machine that goes silent (in a second application whose workers have loopback addresses of their own, 127.0.0.2 to 127.0.0.4, because Spark tells machines apart by host name; it reads `/proc`, so this part needs Linux; repeated, with a new worker between), collects the same totals three times through a Spark Connect server in a process of its own, saves the live UI's Stages tab and two stage pages (`out/ep04-ui`, not in git), checks every figure the script states, and writes `public/spark04/ui.json`. Then `ep04_columns.py` (a second, no Spark) reads the footers of 2025's files in the archive the run read and writes each column's compressed bytes to `public/spark04/columns.json` (3 checks against `ui.json`). Episode 5's `ep05_checks.py` (joins; about 8 minutes) starts the same cluster and writes Episode 0's directory of 2,000 stores and five regions twice: as one Parquet file (`out/demo-data/ep05_stores`), and in an Apache Derby database (the Java database inside Spark's own jars) packed into a jar (`out/demo-data/ep05_stores_db/stores.jar`), which Derby opens read-only, so the driver and both executors can open it at once; Spark reads it over JDBC. It joins 2025's receipts to each, with and without a `broadcast` hint, and keeps every store with a left outer join: once joined to the receipts, and once to Episode 4's totals, added up by store first. For each, it saves the plan before and after the run, the jobs, stages and tasks with their times, the SQL entries with their plans, and what each executor received for the broadcast, read from the executors' own logs. Plans only, it tests the broadcast limit at the directory's own estimate, which side of a left, right or full join can be the copy, and a left join on a condition that is not a key. It runs each join five more times, the database's join twice more with adaptive query execution off, Episode 4's totals joined back to the receipts, and a wide table that is small on disk and large in memory. It saves the live UI's SQL pages and Jobs tab (`out/ep05-ui`, not in git) and writes `public/spark05/ui.json`. It then checks each figure and claim of Episode 5's script (`episodes/spark05/script.txt`) against the run: 36 checks, all passing in the final run.
                                A demo runs its notebook's cells from text and writes the figures the film draws to public/<id>/ui.json
    src/story/, src/films/      the story films: shared engine, and one folder per film (see above)
    bench/                      render_story.mjs (story films), same.mjs (has a film changed?), joins.mjs (do the scenes join?), stills.mjs, thumbs.mjs,
                                render_beats.mjs (the earlier timeline films), benchmarks
    public/                     narration, baked Blender set, generated assets

## Rules the code follows (each one was a bug or a measured cost)

1. Everything visible is a pure function of the frame number. No clocks, no `useFrame` deltas.
2. Words are never textures. All text in the world goes through `WorldLabels` (DOM, anchored to
   3D positions), so type is sharp at every distance.
3. Lines are geometry or screen-space fat lines, never 1 px WebGL hairlines.
4. Antialiasing is on (`msaa: 4`); bloom is restrained (`bloom: 0.5`); depth of field is opt-in.
5. Assets that appear mid-shot hold the frame and force a redraw (`useTex`).
6. Only animate live uniforms on post effects; constructor arguments rebuild the effect.
7. Real photographs never enter git, cleared or not (`.gitignore` names each person's files in `public/portraits/`). A photograph is used in a film only when its row in `credits.md` is complete. The maker keeps the processed portraits in `portraits-private.zip`; unzip it at the top of the repository before rendering, or the render stops with "Could not load portraits/...". Drawn title pages are not photographs and are in git. The Spark series uses no photographs at all; to draw the older films without them (for `bench/same.mjs`), `python3 scripts/standin_portraits.py make` writes plain grey stand-ins (ignored by git) and `remove` deletes them.
8. One browser tab per render process. Two tabs in one browser share the software GL context and
   now and then return a frame made of repeated tiles (seen as flashes). `render_story.mjs` splits a
   scene between two single-tab processes instead, and checks every finished frame.

## Status of the content

Three portraits are real (Bachman, Gray, Stonebraker) and Codd's card shows his 1970 paper as a drawn stand-in
(`scripts/make_document_card.py`); the other 77 are placeholders, as are the scratch narration
voice and the opening, Perlis, Dijkstra and ripple visuals. `src/data/laureates.ts` was written
from general knowledge and must be verified against amturing.acm.org.
