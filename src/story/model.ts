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
export type BeamView = {key: string; from: V3; to: V3; f: number; opacity: number; lift?: number; gain?: number};   // lift: how high the arc rises
export type TextView = {
  key: string; at: V3; dx?: number; dy?: number; leader?: boolean; align?: 'left' | 'center'; opacity: number;
  style: 'tag' | 'title' | 'serif' | 'quote' | 'name' | 'side' | 'cell' | 'query' | 'code' | 'cost' | 'badge' | 'count' | 'credit' | 'cast';
  text: string; sub?: string; tint?: string; cursor?: boolean;
  full?: string;                    // typed text: the whole text, so its box has its final size from the first letter
  world?: number;                   // text height in world units: the text grows and shrinks with the model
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
export type ModelState = {
  rooms: RoomView[]; records: RecordView[]; strips: StripView[]; walkers: WalkerView[]; marks: MarkView[];
  stands: StandView[]; tables: TableView[]; beams: BeamView[]; texts: TextView[];
  rim: number;                      // brightness of the lit wall edges
  tokens?: TokenView[]; panes?: PaneView[];
  dark?: number;                    // 0..1: the power is out
  surface?: SurfaceView; pulses?: PulseView[]; field?: FieldView; slabs?: SlabsView; machines?: MachinesView;
};
