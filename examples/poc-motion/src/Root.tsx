import { Composition } from "remotion";
import { BOARD_SCRIPT, FLOW } from "./board";
import { FlowDots, flowSignals, simulateFlow } from "./fx/flow";
import { FxBoard } from "./fx/FxBoard";
import { fxPlan } from "./fx/plan";
import { penEnvelope, PenSound } from "./fx/sound";

const FPS = 30;
const PLAN = fxPlan(BOARD_SCRIPT, FPS);
const SIM = simulateFlow(FLOW, PLAN.marks, FPS, PLAN.endFrame);
const SIGNALS = flowSignals(SIM);
const ENVELOPE = penEnvelope(PLAN.pen, FPS, PLAN.endFrame);

const Video: React.FC = () => (
  <>
    <FxBoard plan={PLAN} signals={SIGNALS} overlay={(frame) => <FlowDots sim={SIM} frame={frame} />} />
    <PenSound envelope={ENVELOPE} file="pen-scratch.wav" />
  </>
);

export const RemotionRoot: React.FC = () => (
  <Composition id="PocMotion" component={Video} durationInFrames={PLAN.endFrame} fps={FPS} width={1920} height={1080} />
);
