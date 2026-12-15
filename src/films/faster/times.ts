import type {BenchTimes} from './bench';
import type {CaseTimes} from './case';
import type {CloseTimes} from './close';
import type {CountTimes} from './count';
import type {LineTimes} from './line';
import type {OpeningTimes} from './opening';
import type {TestTimes} from './test';
import type {WallTimes} from './wall';

/** When things are said, for every scene of the film. A scene may look at the scenes before it. */
export type FasterTimes = {opening: OpeningTimes; bench: BenchTimes; wall: WallTimes; count: CountTimes; case: CaseTimes; line: LineTimes; test: TestTimes; close: CloseTimes};
