import { Composition } from "remotion";
import { BOARD_SCRIPT } from "./board";
import { FxBoard, planFx } from "./fx";

const FPS = 30;
const PLAN = planFx(BOARD_SCRIPT, FPS);

const Video: React.FC = () => <FxBoard plan={PLAN} />;

export const RemotionRoot: React.FC = () => (
  <Composition id="PocHandEraserSplit" component={Video} durationInFrames={PLAN.endFrame} fps={FPS} width={1920} height={1080} />
);
