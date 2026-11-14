import { z } from "zod";
import { sanitizeUrl } from "./lesson-content-url"; // adjust to wherever you extracted it
import { LessonBlockType,  LessonInlineType} from "./lesson-content-enum";
import { HEADING_LEVELS } from "./lesson-content-const";

const lessonUrlSchema = z.string().refine((url) => sanitizeUrl(url) !== null, {
    message: "Invalid or unsafe URL",
});

export const lessonHeadingLevelSchema = z.literal(HEADING_LEVELS);

export const lessonInlineTextSchema = z.strictObject({
    type: z.literal(LessonInlineType.Text),
    text: z.string(),
});

export const lessonInlineLineBreakSchema = z.strictObject({
    type: z.literal(LessonInlineType.LineBreak),
});

export const lessonInlineLinkSchema = z.strictObject({
    type: z.literal(LessonInlineType.Link),
    href: lessonUrlSchema,
    get children() {
        return z.array(lessonInlineNodeSchema).min(1); // parser never emits an empty link
    },
});

export const lessonInlineFormattingSchema = z.strictObject({
    type: z.union([
        z.literal(LessonInlineType.Bold),
        z.literal(LessonInlineType.Italic),
        z.literal(LessonInlineType.Code),
    ]),
    get children() {
        return z.array(lessonInlineNodeSchema).min(1);
    },
});

export const lessonInlineNodeSchema = z.discriminatedUnion("type", [
    lessonInlineTextSchema,
    lessonInlineLinkSchema,
    lessonInlineFormattingSchema,
    lessonInlineLineBreakSchema,
]);

export const lessonParagraphSchema = z.strictObject({
    type: z.literal(LessonBlockType.Paragraph),
    content: z.strictObject({
        children: z.array(lessonInlineNodeSchema).min(1),
    }),
});

export const lessonHeadingSchema = z.strictObject({
    type: z.literal(LessonBlockType.Heading),
    content: z.strictObject({
        level: lessonHeadingLevelSchema,
        children: z.array(lessonInlineNodeSchema).min(1),
    }),
});

export const lessonImageSchema = z.strictObject({
    type: z.literal(LessonBlockType.Image),
    content: z.strictObject({
        src: lessonUrlSchema,
        alt: z.string(), // required but may be "" (the parser outputs "" when missing)
    }),
});

export const lessonVideoSourceSchema = z.strictObject({
    src: lessonUrlSchema,
    mimeType: z.string().nullable(),
});

export const lessonVideoSchema = z.strictObject({
    type: z.literal(LessonBlockType.Video),
    content: z.strictObject({
        sources: z.array(lessonVideoSourceSchema).min(1),
    }),
});

export const lessonIframeSchema = z.strictObject({
    type: z.literal(LessonBlockType.Iframe),
    content: z.strictObject({
        src: lessonUrlSchema,
    }),
});

export const lessonCodeBlockSchema = z.strictObject({
    type: z.literal(LessonBlockType.CodeBlock),
    content: z.strictObject({
        language: z.string().nullable(),
        code: z.string().min(1),
    }),
});

export const lessonListItemSchema = z.strictObject({
    get blocks() {
        return z.array(lessonBlockSchema).min(1); // parser drops empty <li>
    },
});

export const lessonListSchema = z.strictObject({
    type: z.literal(LessonBlockType.List),
    content: z.strictObject({
        isOrdered: z.boolean(),
        items: z.array(lessonListItemSchema).min(1),
    }),
});

export const lessonTableCellSchema = z.strictObject({
    isHeader: z.boolean(),
    colSpan: z.number().int().min(1).max(100),
    rowSpan: z.number().int().min(1).max(100),
    get blocks() {
        return z.array(lessonBlockSchema); // NO .min(1): empty cells are legitimate
    },
});

export const lessonTableRowSchema = z.strictObject({
    cells: z.array(lessonTableCellSchema).min(1),
});

export const lessonTableSchema = z.strictObject({
    type: z.literal(LessonBlockType.Table),
    content: z.strictObject({
        caption: z.array(lessonInlineNodeSchema).min(1).nullable(),
        rows: z.array(lessonTableRowSchema).min(1),
    }),
});

export const lessonBlockSchema = z.discriminatedUnion("type", [
    lessonParagraphSchema,
    lessonHeadingSchema,
    lessonImageSchema,
    lessonVideoSchema,
    lessonIframeSchema,
    lessonListSchema,
    lessonCodeBlockSchema,
    lessonTableSchema,
]);

export const lessonContentSchema = z.array(lessonBlockSchema);

