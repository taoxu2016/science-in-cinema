// The model on the table, as plain numbers. Each scene (rooms.ts, tables.ts, ...) produces one
// ModelState for any moment of the narration; ModelScene.tsx draws it and Story.tsx sets the text.
export const COLS = 6, ROWS = 4, CELL = 2, BOX = 1.72, WALL_H = 0.5, WALL_T = 0.06, DOOR = 0.56, FLOOR_T = 0.06;
export const KINDS = ['customer', 'order', 'part'] as const;
export type Kind = (typeof KINDS)[number];

// Colour carries meaning. Amber: Bachman's world, walls you walk through. Cyan: Codd's tables.
// Red: a route that no longer works. Each kind of record keeps one tint for the whole film.
export const AMBER = '#ffb45e', RED = '#ff4b3a', CYAN = '#7fe3ff';
export const KIND_TINT: Record<Kind, string> = {customer: '#ffb45e', order: '#8fd6c8', part: '#b9a6ff'};

// Codd's tables: one per kind of record, side by side. A record becomes a row; its coloured
// stripe becomes the first cell (its own number). The second cell of an order row holds a
// customer number, the second cell of a part row holds an order number.
export const TABLE = {width: 3.3, row: 0.34, pitch: 0.42, gap: 1.0, cols: [-1.2, -0.15, 1.05], colW: [0.9, 1.2, 1.2], top: -1.42, rows: 8};
export const tableX = (k: number) => (k - 1) * (TABLE.width + TABLE.gap);
export const rowZ = (j: number) => TABLE.top + j * TABLE.pitch;
export const cellAt = (k: number, j: number, c: number): [number, number, number] => [tableX(k) + TABLE.cols[c], 0.05, rowZ(j)];

export type V3 = [number, number, number];
export type RoomView = {id: number; x: number; y: number; z: number; doors: boolean[]; rise: number; open: number; fall: number};
export type RecordView = {
  id: number; kind: Kind; x: number; y: number; z: number; yaw: number;
  lit: number;                      // as a card: how brightly it is lit
  m: number;                        // 0 = a card in a room, 1 = a row of a table
  fk: Kind | null;                  // as a row: whose number its second cell holds
  glow: number; keyGlow: number; fkGlow: number; fkText: number;
  scale?: number;                   // 0..1: the record grows into place (default 1)
  keyTint?: string; fkTint?: string; fkShow?: number;   // a row put to another use (a bank account): its cells recoloured
};
export type StripView = {key: string; a: [number, number]; b: [number, number]; f: number; y: number; w: number; color: string; to: string; mix: number; gain: number; opacity: number};
export type WalkerView = {key: string; x: number; y: number; z: number; show: number; red: number};
export type MarkView = {key: string; x: number; z: number; alongX: boolean; show: number};
export type StandView = {key: string; image: string; at: V3; height: number; aspect: number; show: number; tint: string; backing: boolean};
export type TableView = {key: string; x: number; z?: number; show: number};
export type BeamView = {key: string; from: V3; to: V3; f: number; opacity: number; lift?: number; gain?: number; tint?: string};   // lift: how high the arc rises
export type TextView = {
  key: string; at: V3; dx?: number; dy?: number; leader?: boolean; align?: 'left' | 'center' | 'right'; opacity: number;   // right: it ends at the point
  style: 'tag' | 'title' | 'serif' | 'quote' | 'name' | 'side' | 'cell' | 'query' | 'code' | 'cost' | 'badge' | 'count' | 'credit' | 'cast' | 'tally' | 'notebook' | 'sparkui' | 'pill'
    | 'line';                          // 'line': a sentence on the viewer's side, under the notebook (DM Sans 30 px)
  text: string; sub?: string; tint?: string; cursor?: boolean;
  full?: string;                    // typed text: the whole text, so its box has its final size from the first letter
  world?: number;                   // text height in world units: the text grows and shrinks with the model
  screen?: [number, number];        // pinned to the screen instead of the model: this point of a 1920 x 1080 frame (`at` is then unused)
  cells?: NotebookCell[];           // style 'notebook': the cells, top to bottom (`text` is its title, `sub` unused)
  ui?: SparkUiView;                 // style 'sparkui': pages of the Spark UI, close up (`text` unused)
};
/** A line of the Spark UI close-up: words exactly as the UI prints them (a close-up may leave lines out; it never rewords one). */
export type SparkUiLine = {text: string; mono?: boolean; show?: number; lit?: number; tint?: string;
  marks?: {text: string; tint: string; on: number}[]};   // parts of the line lit in a colour (every place they occur)
/** One query of the SQL / DataFrame tab, opened: its head, and its plan as the UI draws it (top: the scan; edges labelled
 *  with the rows that passed along them). A card opens over the graph below one node, as the UI shows a node's details. */
export type SparkUiQuery = {
  title: string; show: number;
  head: {label: string; value: string; lit?: number; tint?: string}[];
  nodes: SparkUiNode[];
  edges: (string | null)[];         // the label on the edge below each node (none under the last)
  edgeLit?: number[];               // how lit each edge's label is
  card?: {show: number; under: number; lines: SparkUiLine[]};   // node `under`'s details, opened from it over the graph below (as the UI's tooltip does)
  compact?: boolean;                // node names a size smaller (a narrow column: two pages side by side). Left out: the usual size
  branch?: {at: number; nodes: SparkUiNode[]; edges: (string | null)[]; edgeLit?: number[]};
                                    // a second input (Episode 5: a join's two sides): the chain's nodes above node `at` stand on the left,
                                    // the branch's (top to bottom) on the right, and the last of each runs into node `at`, which stands
                                    // in the middle with the nodes below it. edges: the label under each branch node. Left out: one chain
};
/** A node of a query's graph: its name as the UI draws it, and lines of its details shown inside its box. */
export type SparkUiNode = {name: string; lit?: number; tint?: string; lines?: SparkUiLine[]};
/** A query's Plan Details (Episode 5), as its page prints them under the graph: the plan's text in monospace, each line exactly as
 *  printed with its indent. A close-up may leave lines out: a gap (a faint rule, no text) stands where they were. */
export type SparkUiDetails = {show: number; title: string; head: {label: string; value: string; lit?: number; tint?: string}[]; heading: string;
  lines: (SparkUiLine | {gap: true; show?: number})[]};
/** The Spark UI, close up, in the channel's dark: the tab bar, then a list (a table), or queries opened side by side. */
export type SparkUiView = {
  tabs: string[]; tab: string; tabOn?: number; tabLit?: number;   // tabOn: the open tab is marked (0..1); tabLit: and lit, when talked about
  width: number; height: number;
  list?: {show: number; title: string; heading: string; cols: string[]; widths: number[];
    lines?: SparkUiLine[];            // lines between the title and the heading (a stage page's summary)
    colShow?: number[];               // each column's share of its width, 0..1 (a column coming into the close-up or leaving it; clipped)
    headLit?: number[];               // each column's heading lit, 0..1 (when its word is talked about)
    wrap?: boolean;                   // cells wrap onto more lines, as the UI wraps a long description, and rows grow to fit. Left out: one line
    rows: {cells: string[]; show?: number; lit?: number; tint?: string; link?: number[];   // link: columns printed as links
      marks?: {col: number; text: string; tint: string; on: number}[];   // parts of a cell lit in a colour
      gap?: boolean}[]};                // rows left out above this one (a close-up of a long list): a faint rule stands in for them
  queries?: {show: number; widths: number[]; items: SparkUiQuery[]};
  job?: SparkUiJob;                 // a job's page: its summary and its stages drawn as the UI's DAG visualization draws them
  details?: SparkUiDetails;         // a query's page, scrolled to its Plan Details (Episode 5)
};
/** A job's page (Episode 2): title, summary lines, and the DAG: one box a stage, side by side, each holding the clusters of its
 *  operations (named as the UI names them) with a dot for each RDD; an edge from the last dot of one stage to the first of the
 *  next. A skipped stage is drawn grey, as the UI draws it. */
export type SparkUiJob = {show: number; title: string; lines: SparkUiLine[]; label: string;
  stages: {title: string; skipped?: boolean; lit?: number; tint?: string; titleLit?: number;
    clusters: {name: string; rdds: number; lit?: number; tint?: string}[]}[];
  joinLit?: number; joinTint?: string};
/** One cell of a notebook (the Spark tutorials' code beside the model): real code, and the time it took when it ran.
 *  Every number is 0..1. The cell's edge says what running it did: violet while it only added to the plan, cyan while
 *  it did work (the series' colours). */
export type NotebookCell = {
  code: string;                     // exactly as it ran; lines split at \n
  show: number;                     // the cell's box appears
  type?: number;                    // how much of its code is there (1: all)
  run?: number;                     // its edge burns: it is running now
  kind?: 'plan' | 'work';           // what running it did: violet (planned only) or cyan (work)
  done?: number;                    // it has run: its edge keeps a dim light, and `out` shows
  out?: string;                     // what it printed, such as its time ("0.07 s")
  outLit?: number;                  // the output brightens (while it is being counted, or talked about)
  focus?: number;                   // the cell is being talked about: its border brightens
  marks?: {text: string; tint: string; on: number}[];   // words of its code lit in a colour (every place they occur)
  cursor?: number;                  // 0..1: a cursor at the end of its code (blink it in the scene)
  note?: {text: string; tint: string; on: number};   // a word at the right of its output row (what kind of cell it is), run or not
  grow?: number;                    // 0..1: a cell being inserted opens its space, pushing the cells below down (left out: full)
  printed?: {lines: string[]; show: number; marks?: {text: string; tint: string; on: number}[]};
                                    // what the cell printed, under its code as a notebook shows output: each line exactly as printed,
                                    // wrapped at the cell's width as a notebook wraps it (a crop of the output may leave lines out,
                                    // never reword one); show 0..1 brings it in; marks light words of it (as `marks` for the code)
};
// Money, and the cards that reach for it
export const MONEY = '#8df5b0';
export type TokenView = {key: string; shape: 'coin' | 'card' | 'reader'; at: V3; yaw?: number; tint: string; show: number};
// A veil hides what is underneath; a frame marks what belongs together.
export type PaneView = {key: string; kind: 'veil' | 'frame'; at: V3; w: number; d: number; show: number; tint?: string; gain?: number};
// The plain surface that hides the machinery: it covers everything from behind the camera as far as `far`.
export const SURFACE_Y = 0.55;
export type SurfaceView = {far: number; opacity: number};
export type PulseView = {key: string; at: V3; r: number; show: number; tint: string};   // a ring spreading on the surface
export type FieldView = {show: number};                       // facts beyond counting, as far as the eye can see
export type SlabsView = {wave: number; show: number};         // copies of the tables spreading out: wave = how far they have reached
export type MachinesView = {reel: number; disk: number; spin: number; turn: number};   // a tape reel and a disk, about 1962
export const REEL_AT: V3 = [-3.9, 0, 1.1], DISK_AT: V3 = [2.8, 0, -0.1];
// ---- The workshop (episode 2). An instruction is a card; a drawer holds its list of small steps;
// the bench does one step at a time. Every part is optional in ModelState, so earlier films are untouched.
export const DRAWER = {w: 0.8, h: 0.42, deep: 0.7, pitchX: 0.9, pitchY: 0.5, gap: 0.125, lead: 0.17, tab: 0.25};   // tab: how tall a step stands in its drawer
/** How far a drawer must be pulled out to show a list of this many steps. */
export const pullFor = (steps: number) => DRAWER.lead + (steps - 1) * DRAWER.gap + 0.13;
/** A part drawn small somewhere else: its own coordinates are scaled by s about the origin and moved to `at`. */
export type Frame = {at: V3; s: number};
export type CardView = {
  key: string; at: V3;               // centre of the card
  len: number; d: number;            // its size: along x, and across
  pips: number;                      // which instruction it is, as dots (no words)
  done: number;                      // 0..1: how much of its work has been done
  glow: number; show: number;
  tilt?: number;                     // 0 lying flat, 1 standing upright facing the viewer (a drawer front)
  marks?: number;                    // its work drawn as this many equal steps (0..1: how plainly)
  markN?: number;                    // how many steps (default 5)
};
export type DrawerView = {
  key: string; at: V3;               // centre of its front face when shut; it pulls out towards the viewer (+z)
  pull: number;                      // how far it is pulled out
  steps: number;                     // the length of its list
  active: number;                    // which step is lit (2.5 = half way from step 2 to step 3); -1 = none
  show: number;                      // 0..1: the drawer grows backwards out of its front
  pips?: number; heat?: number;      // heat 0..1: how often it has been opened
  bad?: number; badShow?: number;    // one step of the list has gone wrong: which, and how plainly it shows (the only red in episode 2)
  cool?: number;                     // 0..1: one of the simple machine's drawers (cyan instead of amber)
  tally?: number;                    // 0..1: the count of how often it was opened, shown as a green bar filling its front
  frame?: Frame;
};
export type PadView = {x: number; fire: number; valve: number};   // one working part of the machine; valve 0..1: drawn as a unit of valves
export type BenchView = {
  key: string; at: V3;               // centre of its footprint on the table
  w: number; d: number; h: number;   // size; h is the height of the top when fully risen
  rise: number;                      // 0..1: from a chassis lying on the table to a bench
  show: number; pads: PadView[];
  glow?: number;                     // extra light on its edges
  plain?: boolean;                   // a plain block with nothing on it: what the drawers stand on
  cool?: number;                     // 0..1: the simple machine (cyan edges instead of amber)
  mats?: {x: number; w: number; show: number}[];   // where cards lie on it, when there is more than the one place in the middle (a line of stations)
  frame?: Frame;
};
/** Height of a bench's top surface: a chassis 0.12 high when rise is 0, the full bench when 1. */
export const benchTopY = (h: number, rise: number) => 0.12 + (h - 0.12) * rise;
/** On a bench d deep: how far in front of its centre the pads stand (negative: behind), and where a card lies to be worked on. */
export const padZ = (d: number) => -d / 2 + 0.26;
export const workZ = (d: number) => d / 2 - 0.375;
/** Height of a pad above the bench top: its base, and its valves when they stand. */
export const padTop = (valve: number) => 0.07 + 0.36 * valve;
export type WireView = {key: string; pts: [V3, V3, V3, V3]; f: number; lit: number; opacity: number; frame?: Frame};   // one wire of the tangle, drawn as far as f
// A covered stretch of the cards' path: what goes in at one end comes out changed at the other (the compiler).
export type GateView = {key: string; at: V3; w: number; d: number; h: number; show: number; glow?: number; tint?: string};   // at: the middle of its floor; w along the path (x)
// A chip: a small square of silicon with the line on it, drawn as one track with a light running along it (no number of stations).
export type ChipView = {key: string; at: V3; size: number; show: number; tint?: string; lit?: number; run?: number; grid?: number};   // lit 0..1: its line is drawn; run: where the light is (a running number; once along for every 5), -1 none; grid: ruled into 2^grid squares a side (transistors getting smaller)
// A phone lying on the table, screen up. lift: picked up and turned to the viewer; see: its case turns to glass, to show what is inside.
export type PhoneView = {key: string; at: V3; size: number; show: number; lit?: number; lift?: number; see?: number};   // size: its length
export type SparkView = {key: string; at: V3; show: number; tint?: string; r?: number; pool?: number; orb?: boolean};   // a point of light on its way somewhere. orb: it hangs in the air, so its glow faces the viewer instead of lying flat
// ---- The row (episode 3). A card stands upright, as tall as the thing it stands for; a tile lies on the table for
// every check a method makes, so the work it does becomes a shape. Both are optional in ModelState.
export type UprightView = {
  key: string; at: V3;               // the middle of its foot
  w: number; h: number;              // its width, and its height when fully risen
  glow: number;                      // 0..1: lit, while it is being checked
  show: number;                      // 0..1: it rises out of the table
  edge?: number;                     // 0..1: its top edge is lit (it stands where it belongs)
  tint?: string;                     // the colour of that edge
};
export type TileView = {x: number; z: number; show: number; lit: number};   // lit: 0 a faint mark, about 0.6 lying there, 1 just laid
export type TilesView = {key: string; size: number; tint: string; y?: number; tiles: TileView[]};   // all the tiles of one colour
import type {SparkState} from './spark/model';
export type ModelState = {
  rooms: RoomView[]; records: RecordView[]; strips: StripView[]; walkers: WalkerView[]; marks: MarkView[];
  stands: StandView[]; tables: TableView[]; beams: BeamView[]; texts: TextView[];
  rim: number;                      // brightness of the lit wall edges
  tokens?: TokenView[]; panes?: PaneView[];
  dark?: number;                    // 0..1: the power is out
  surface?: SurfaceView; pulses?: PulseView[]; field?: FieldView; slabs?: SlabsView; machines?: MachinesView;
  benches?: BenchView[]; drawers?: DrawerView[]; cards?: CardView[]; wires?: WireView[]; sparks?: SparkView[]; gates?: GateView[]; chips?: ChipView[]; phones?: PhoneView[];
  uprights?: UprightView[]; tiles?: TilesView[];
  spark?: SparkState[];             // the Spark series' kit (src/story/spark): one table, or two side by side
};
