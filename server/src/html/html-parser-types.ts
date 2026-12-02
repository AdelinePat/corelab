import {
    LessonBlockType,
    LessonInlineType,
} from "../lessons/lessons-content/lesson-content-enum";
import type { LessonBlock } from "../lessons/lessons-content/lesson-content-types";
import { HEADING_LEVELS } from "../lessons/lessons-content/lesson-content-const";
import type { LessonHeadingLevel } from "../lessons/lessons-content/lesson-content-types";

export const LIST_ORDERED_BY_TAG = new Map<string, boolean>([
    ["ul", false],
    ["ol", true],
]);

export const HEADING_LEVEL_BY_TAG = new Map<string, LessonHeadingLevel>(
    HEADING_LEVELS.map((level): [string, LessonHeadingLevel] => [
        `h${level}`,
        level,
    ]),
);

export const BLOCK_TAGS: Record<LessonBlockType, readonly string[]> = {
    [LessonBlockType.Paragraph]: ["p"],
    [LessonBlockType.Heading]: [...HEADING_LEVEL_BY_TAG.keys()],
    [LessonBlockType.Image]: ["img"],
    [LessonBlockType.Video]: ["video"],
    [LessonBlockType.Iframe]: ["iframe"],
    [LessonBlockType.List]: [...LIST_ORDERED_BY_TAG.keys()],
    [LessonBlockType.CodeBlock]: ["pre"],
    [LessonBlockType.Table]: ["table"],
};

export const INLINE_TAGS: Record<
    Exclude<LessonInlineType, LessonInlineType.Text>,
    readonly string[]
> = {
    [LessonInlineType.Link]: ["a"],
    [LessonInlineType.Bold]: ["strong", "b"],
    [LessonInlineType.Italic]: ["em", "i"],
    [LessonInlineType.Code]: ["code"],
    [LessonInlineType.Underline]: ["u", "ins"],
    [LessonInlineType.Crossed]: ["s", "strike", "del"],
    [LessonInlineType.Color]: ["font"], // <font color="red">, old HTML still made by some tools
    [LessonInlineType.Highlight]: ["mark"],
    [LessonInlineType.LineBreak]: ["br"],
};

export type HtmlDocument = LessonBlock[];
