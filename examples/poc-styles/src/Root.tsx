import { Composition } from "remotion";
import { Compare, COMPARE_FRAMES } from "./Compare";
import { THEME_NAMES, type ThemeName } from "./fx/theme";
import { ThemedBoard } from "./fx/ThemedBoard";
import { THEMES } from "./fx/themes";
import { FPS, PLANS } from "./plans";

const SIZE = { width: 1920, height: 1080 } as const;

const compositionId = (name: ThemeName) => `Styles${name.charAt(0).toUpperCase()}${name.slice(1)}`;

const Themed: React.FC<{ name: ThemeName }> = ({ name }) => <ThemedBoard plan={PLANS[name]} theme={THEMES[name]} />;

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="StylesCompare" component={Compare} durationInFrames={COMPARE_FRAMES} fps={FPS} {...SIZE} />
    {THEME_NAMES.map((name) => (
      <Composition
        key={name}
        id={compositionId(name)}
        component={Themed}
        defaultProps={{ name }}
        durationInFrames={PLANS[name].endFrame}
        fps={FPS}
        {...SIZE}
      />
    ))}
  </>
);
