import { Composition } from "remotion";
import { BOARD, BOARD_SCRIPT, START } from "./board";
import { CanvasBoard } from "./fx/canvas-board";
import { planCanvas } from "./fx/canvas-plan";

const FPS = 30;
const PLAN = planCanvas(BOARD_SCRIPT, FPS, { board: BOARD, start: START });

const Video: React.FC = () => <CanvasBoard plan={PLAN} />;

export const RemotionRoot: React.FC = () => (
  <Composition id="PocCamera" component={Video} durationInFrames={PLAN.endFrame} fps={FPS} width={1920} height={1080} />
);
