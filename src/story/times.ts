import type {BankTimes, DealTimes} from './bank';
import type {DebateTimes} from './debate';
import type {CloseTimes, CodaTimes} from './ending';
import type {OpenTimes} from './opening';
import type {Times as RoomTimes} from './rooms';
import type {TableTimes} from './tables';
import type {TestTimes} from './test';

/** When things are said, for every scene. A scene may look at the scenes before it. */
export type StoryTimes = {open: OpenTimes; rooms: RoomTimes; tables: TableTimes; debate: DebateTimes; test: TestTimes; bank: BankTimes; deal: DealTimes; coda: CodaTimes; close: CloseTimes};
