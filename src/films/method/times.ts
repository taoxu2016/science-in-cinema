import type {BadDayTimes} from './badday';
import type {CountTimes} from './count';
import type {RaceTimes} from './race';
import type {SixpenceTimes} from './sixpence';
import type {SplitTimes} from './split';
import type {TowerTimes} from './tower';
import type {TriangleTimes} from './triangle';

/** When things are said, for every scene of the film. A scene may look at the scenes before it. */
export type MethodTimes = {triangle: TriangleTimes; split: SplitTimes; sixpence: SixpenceTimes; badday: BadDayTimes; count: CountTimes; race: RaceTimes; tower: TowerTimes};
