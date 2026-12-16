import {boomCamera, type CamPose} from '../../story/kit';
import {AMBER, MONEY, RED, type ModelState, type TextView, type V3} from '../../story/model';
import {CAM, PART, archive, broadcast, disk, machines, paneShuffle, partition, partitions, planPane, shuffleArcs, slotAt, slotNodes, tileSpots, totals,
  yearLabels, type PartView} from '../../story/spark/model';
import {AMOUNT, L, STORE, YEAR0, sparkModel} from './stage';

// Not a scene of the film: every part of the kit in every state, in one picture, to look at after changing Parts.tsx.
// To see it, add this line to SCENES in film.ts for a moment, then `node bench/stills.mjs 0 spark-Kit 1`:
//   {id: 'Kit', from: () => 0, to: () => 1, at: () => ({state: kitSheetState(), pose: kitSheetCamera()})},
// Machine 1: working (cyan). 2: kept (green), memory band part full. 3: one skewed pile (red, hatched) among working ones.
// 4: gone dark, its disk tray out. 5: planned (dashed violet). On the pane: recipes, planned boxes, and the plain
// shuffle's traffic in red. On the table: a shuffle in amber, a pile on its way to the disk, the directory and its
// copies, small numbers (tiles, under the first kept pile) and totals (green bars).
export function kitSheetState(): ModelState {
  const parts: PartView[] = [
    ...partitions(L, (m, c) => (m === 0 ? PART.working : m === 1 ? PART.kept : m === 2 ? (c === 1 ? PART.skewed(6) : c === 3 ? null : PART.working) : m === 3 ? {...PART.kept, dim: 1} : PART.planned)),
    ...totals(L, [0.5, 1.25, 0.75, 1.5, 1.0], () => PART.kept),
    {...partition(L, 2, 3, PART.moving, [slotAt(L, 2, 3)[0], 0.25, L.disk.z - 0.75] as V3), key: 'toDisk'},
  ];
  const dir: V3 = [-4.6, 0.55, L.frontZ - 0.2];
  const texts: TextView[] = yearLabels(L, YEAR0, {pull: (i) => (i === 2 ? L.drawer.pull : 0), opacity: (i) => (i > 5 ? 0.32 : 1)});
  return {
    ...sparkModel({
      machines: machines(L, {work: (m) => (m === 0 || m === 2 ? 1 : 0), dark: (m) => (m === 3 ? 1 : 0), mem: (m) => (m === 1 ? 0.6 : 0), tray: (m) => (m === 3 ? 1 : 0)}),
      parts,
      archive: archive(L, {pull: (i) => (i === 2 ? L.drawer.pull : 0), dim: (i) => (i > 5 ? 1 : 0), rest: 1, picks: (i) => (i === 2 ? [{i: STORE, out: 1}, {i: AMOUNT, out: 1}] : undefined)}),
      pane: planPane(L, 1, paneShuffle(L, 1, RED), [...slotNodes(L, 'card', (m) => (m < 4 ? 1 : 0)), ...slotNodes(L, 'box', (m) => (m === 4 ? 1 : 0))]),
      disks: [disk(L, 1, 0.6)],
      sheets: [{key: 'directory', at: dir, w: 0.9, h: 0.62, show: 1, stand: 1}, ...broadcast(L, dir, (m) => (m + 1) / 6)],
    }, texts),
    beams: shuffleArcs(L, 1, AMBER, 0.7),
    tiles: [{key: 'small', size: 0.1, tint: MONEY, y: L.bench.h + 0.012, tiles: tileSpots(L, 1, 0, 5).map(([x, z]) => ({x: x + 0.0, z, show: 1, lit: 0.8}))}],
  };
}
export const kitSheetCamera = (): CamPose => boomCamera([{t: 0, ...CAM.whole(L)}, {t: 1, ...CAM.whole(L)}], 0);
