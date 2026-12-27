import { ARABIC, ENGLISH, makeVideo } from "sabbura";
import { Composition } from "remotion";
import settings from "../../../sabbura.config";
import { waterCycle } from "./board";
import media from "./data/media.json";
import timeline from "./data/timeline.json";
import { ARABIC_LABELS, ENGLISH_LABELS } from "./labels";

export const VIDEOS = {
  [ENGLISH]: makeVideo(settings, { script: waterCycle(ENGLISH_LABELS, false), timeline, media }),
  [ARABIC]: makeVideo(settings, { script: waterCycle(ARABIC_LABELS, true), timeline, media }),
};
const { en, ar } = VIDEOS;

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="WaterCycle" component={en.Video} durationInFrames={en.FRAMES} fps={en.fps} width={en.width} height={en.height} />
    <Composition id="WaterCycleArabic" component={ar.Video} durationInFrames={ar.FRAMES} fps={ar.fps} width={ar.width} height={ar.height} />
  </>
);
