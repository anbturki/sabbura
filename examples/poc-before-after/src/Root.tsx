import { Composition } from "remotion";
import { BOARD_SCRIPT } from "./board";
import { fxPlan } from "./fx/layers";
import { LayeredBoard } from "./fx/LayeredBoard";

const FPS = 30;
const PLAN = fxPlan(BOARD_SCRIPT, FPS);

const Video: React.FC = () => <LayeredBoard plan={PLAN} />;

export const RemotionRoot: React.FC = () => (
  <Composition id="PocBeforeAfter" component={Video} durationInFrames={PLAN.endFrame} fps={FPS} width={1920} height={1080} />
);
