import { Composition } from "remotion";
import { BoardSequence, boardsLength } from "./fx/boards";
import { FxBoard } from "./fx/FxBoard";
import { fxPlan } from "./fx/plan";
import { BARS } from "./boards/bars";
import { COUNTER_MODES_BOARD } from "./boards/counterModes";
import { TIMELINE } from "./boards/timeline";
import { TRAFFIC } from "./boards/traffic";

const FPS = 30;
const FADE = 15;
const PLANS = [TIMELINE, BARS, TRAFFIC].map((steps) => fxPlan(steps, FPS));
const MODES = fxPlan(COUNTER_MODES_BOARD, FPS);

const Video: React.FC = () => <BoardSequence plans={PLANS} fade={FADE} />;
const Modes: React.FC = () => <FxBoard plan={MODES} />;

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="PocData" component={Video} durationInFrames={boardsLength(PLANS, FADE)} fps={FPS} width={1920} height={1080} />
    <Composition id="PocDataCounterModes" component={Modes} durationInFrames={MODES.endFrame} fps={FPS} width={1920} height={1080} />
  </>
);
