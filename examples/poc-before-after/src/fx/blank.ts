import { CENTER, LEFT, line, SHADOWS_INTO_LIGHT, textWidth, write, type Pen, type Stroke } from "sabbura";
import { leftEdge, type TextPlacement } from "./bounds";

export type BlankSentence = {
  before: string;
  after?: string;
  answer: string;
};

export type FilledBlank = {
  /** The sentence in reading order: words before, the blank line, words after. */
  sentence: Stroke[];
  /** The missing word, centred on the blank. Draw it as its own step after a pause. */
  answer: Stroke[];
};

const BLANK_PADDING = 40;
const MIN_BLANK = 140;
const LINE_DROP = 10;

/** A one-line sentence with a gap the width of the answer, and the answer itself placed on the gap. */
export const fillBlank = (parts: BlankSentence, at: TextPlacement, pen: Pen, answerPen: Pen): FilledBlank => {
  const { before, after = "", answer } = parts;
  const { size, baseline, font = SHADOWS_INTO_LIGHT, align = LEFT } = at;
  const space = textWidth(" ", size, font) + 6;
  const blank = Math.max(MIN_BLANK, textWidth(answer, size, font) + BLANK_PADDING);
  const beforeW = textWidth(before, size, font);
  const afterW = after.length > 0 ? space + textWidth(after, size, font) : 0;
  const total = beforeW + space + blank + afterW;
  const startX = leftEdge(at.x, total, align);
  const blankX = startX + beforeW + space;
  const words = { baseline, size, font, ...pen };
  return {
    sentence: [
      ...write(before, { x: startX, ...words }),
      ...line([blankX, baseline + LINE_DROP], [blankX + blank, baseline + LINE_DROP - 2], pen),
      ...(after.length > 0 ? write(after, { x: blankX + blank + space, ...words }) : []),
    ],
    answer: write(answer, { x: blankX + blank / 2, baseline, size, font, align: CENTER, ...answerPen }),
  };
};
