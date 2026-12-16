import {boomCamera, cueTime, ease, lerp, mixHex, type CamKey, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView} from '../../story/model';
import {CAM, CYAN, MONEY, PART, STEEL, archive, disk, machines, paneAt, partitions, planPane, slotNodes, type SparkState, type View} from '../../story/spark/model';
import {objectionCamera, objectionSpark, objectionState, page} from './objection';
import {FAILED} from './rounds';
import {L, MEMORY_PANE, memoryEndSpark, memoryEndState, sparkModel} from './stage';
import type {SparkTimes} from './times';

// Scene 4, Memory: Spark, 2010. It starts on the last picture of Objection and ends on the picture in stage.ts
// (memoryEndState), from which Plan starts.
//   "At UC Berkeley, a PhD student named Matei Zaharia and his colleagues took another road."   the drawers shut; "UC Berkeley", his name in type
//   "In 2010 they described Spark."                               "2010"; the paper's drawn title page stands over the archive; "Spark"
//   "when the same data is needed again, keep it in the machines' memory"   the piles turn green where they lie: kept
//   "instead of sending it down to disk and back"                 the disk slab glows once and closes
//   "And for safety, Spark keeps a short recipe for how each piece was made."   the page and the names go; the pane appears; a recipe card over every slot; "recipe"
//   "If a machine fails"                                          one machine goes dark and its four piles are lost; its recipes are still there
//   "Spark reads the recipe and remakes just that piece."         those four cards light; the machine comes back; each piece is remade (cyan), then kept (green)

export type MemoryTimes = Record<'start' | 'berkeley' | 'zaharia' | 'y2010' | 'spark' | 'keep' | 'instead' | 'safety' | 'recipe' | 'fails' | 'reads' | 'remakes' | 'end', number>;
export function memoryTimes(words: Word[], start: number, end: number): MemoryTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, berkeley: c('At UC Berkeley', 1), zaharia: c('Matei Zaharia'), y2010: c('In 2010', 1), spark: c('described Spark', 1), keep: c('keep it in'), instead: c('instead of sending'),
    safety: c('And for safety'), recipe: c('a short recipe', 2), fails: c('a machine fails', 2), reads: c('Spark reads the recipe'), remakes: c('remakes just that'), end};
}

const SETTLED = 0.2;                                       // everything has stopped this long before the end, and the picture is stage.ts's from then on
const view = (T: MemoryTimes, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function memoryCamera(t: number, S: SparkTimes): CamPose {
  const T = S.memory, from = objectionCamera(S.objection.end, S).key;
  return boomCamera([{t: T.start, ...from}, view(T, T.start + 1, CAM.whole(L)), view(T, T.end, CAM.whole(L))], t);
}

export function memorySpark(t: number, S: SparkTimes): SparkState {
  const T = S.memory, base = objectionSpark(S.objection.end, S);
  if (t >= T.end - SETTLED) return memoryEndSpark();
  const calm = ease(T.start + 0.1, T.start + 1.4, t), shut = 1 - ease(T.start + 0.2, T.start + 1.6, t);
  const kept = (m: number) => ease(T.keep - 0.1 + m * 0.3, T.keep + 0.7 + m * 0.3, t);
  const dark = ease(T.fails - 0.1, T.fails + 0.4, t) * (1 - ease(T.remakes - 0.7, T.remakes - 0.1, t));
  const lost = ease(T.fails + 0.1, T.fails + 0.6, t);
  const remade = (c: number) => ease(T.remakes + c * 0.3, T.remakes + 0.5 + c * 0.3, t), again = (c: number) => ease(T.remakes + 0.75 + c * 0.3, T.remakes + 1.25 + c * 0.3, t);
  const read = ease(T.reads + 0.1, T.reads + 0.5, t) * (1 - ease(T.remakes + 1.3, T.end - SETTLED - 0.1, t));
  const paneOn = ease(T.safety + 0.2, T.safety + 1.4, t);
  return {
    ...base,
    machines: machines(L, {work: (m, c) => (m === FAILED && t > T.fails - 0.1 ? remade(c) * (1 - again(c)) : lerp(1, 0, Math.max(calm * 0.6, kept(m)))), dark: (m) => (m === FAILED ? dark : 0)}),
    parts: partitions(L, (m, c) => {
      if (m === FAILED && t > T.fails - 0.1) {           // lost with its machine; then remade from its recipe, and kept again
        const back = remade(c);
        return back > 0 ? {...PART.working, fill: back, tint: mixHex(CYAN, MONEY, again(c)), glow: 0.8 * (1 - again(c))} : {...PART.kept, fill: 1 - lost, dim: dark};
      }
      return {...PART.working, tint: mixHex(CYAN, MONEY, kept(m)), glow: lerp(0.85, 0.4, calm) * (1 - kept(m))};
    }),
    archive: archive(L, {pull: (i) => base.archive[i].pull * shut}),
    disks: [disk(L, 1 - ease(T.instead + 1.0, T.instead + 2.2, t), 0.15 + 0.7 * ease(T.instead - 0.1, T.instead + 0.4, t) * (1 - ease(T.instead + 0.8, T.instead + 1.6, t)))],
    pane: planPane(L, MEMORY_PANE, [], slotNodes(L, 'card', (m, c) => ease(T.recipe - 0.4 + (m * L.cores + c) * 0.1, T.recipe + (m * L.cores + c) * 0.1, t), (m) => (m === FAILED ? read : 0)), paneOn),
  };
}

export function memoryState(t: number, S: SparkTimes): ModelState {
  const T = S.memory;
  if (t >= T.end - SETTLED) return memoryEndState();
  const spark = memorySpark(t, S), before = objectionState(S.objection.end, S);
  const gone = 1 - ease(T.safety - 0.2, T.safety + 0.6, t), on = (a: number) => ease(a - 0.1, a + 0.45, t) * gone;
  const texts: TextView[] = [
    ...memoryEndState().texts.map((x, i) => ({...x, at: [x.at[0], x.at[1], x.at[2] + spark.archive[i].pull] as [number, number, number]})),
    ...before.texts.filter((x) => x.key === 'theirs').map((x) => ({...x, opacity: x.opacity * (1 - ease(T.start + 0.1, T.start + 1.0, t))})),
    {key: 'berkeley', at: paneAt(L, -2.9, 1.95), style: 'count', align: 'left', text: 'UC Berkeley', tint: STEEL, opacity: on(T.berkeley)},
    {key: 'zaharia', at: paneAt(L, -2.9, 1.5), style: 'side', align: 'left', text: 'Matei Zaharia', opacity: on(T.zaharia)},
    {key: 'y2010', at: paneAt(L, -2.9, 1.06), style: 'count', align: 'left', text: '2010', tint: STEEL, opacity: on(T.y2010)},
    {key: 'spark', at: paneAt(L, 1.1, 1.3), style: 'quote', align: 'left', text: 'Spark', opacity: on(T.spark)},
    {key: 'recipe', at: paneAt(L, 0, 1.0), style: 'tag', text: 'recipe', tint: '#e9e2ff', opacity: ease(T.recipe - 0.05, T.recipe + 0.45, t) * (1 - ease(T.fails - 0.6, T.fails, t))},
  ];
  return {...sparkModel(spark, texts), stands: [page('paper2010', 'spark2010', ease(T.y2010 + 0.1, T.y2010 + 1.3, t) * gone)]};
}
