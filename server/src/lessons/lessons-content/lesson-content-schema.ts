import { z } from "zod";
import { sanitizeUrl } from "./lesson-content-url";
import { HEX_COLOR_PATTERN } from "./lesson-content-color";
import { LessonBlockType, LessonInlineType } from "./lesson-content-enum";
import { HEADING_LEVELS } from "./lesson-content-const";

const safeUrlSchema = z.string().refine((url) => sanitizeUrl(url) !== null, {
    message: "Invalid or unsafe URL",
});

// only "#rrggbb" (lower case) is stored: no CSS can be slipped in through a color
const hexColorSchema = z.string().regex(HEX_COLOR_PATTERN, {
    message: 'A color must be written "#rrggbb"',
});

/**
 * strict = true  -> what is stored in Mongo (non-empty arrays, safe URLs, "#rrggbb" colors)
 * strict = false -> what the editor may send before normalization
 *                   (empty arrays allowed, URLs and colors are plain strings)
 *
 * Those are the only differences, everything else is shared.
 */
function buildLessonSchemas(strict: boolean) {
    const url = strict ? safeUrlSchema : z.string();
    const color = strict ? hexColorSchema : z.string();

    const nonEmptyArray = <T extends z.ZodType>(item: T) =>
        strict ? z.array(item).min(1) : z.array(item);

    const codeBlockSchema = strict ? z.string().min(1) : z.string();

    const lessonHeadingLevelSchema = z.literal(HEADING_LEVELS);

    const lessonInlineTextSchema = z.strictObject({
        type: z.literal(LessonInlineType.Text),
        text: z.string(),
    });

    const lessonInlineLineBreakSchema = z.strictObject({
        type: z.literal(LessonInlineType.LineBreak),
    });

    const lessonInlineLinkSchema = z.strictObject({
        type: z.literal(LessonInlineType.Link),
        href: url,
        get children() {
            return nonEmptyArray(lessonInlineNodeSchema); // strict: parser never emits an empty link
        },
    });

    const lessonInlineFormattingSchema = z.strictObject({
        type: z.union([
            z.literal(LessonInlineType.Bold),
            z.literal(LessonInlineType.Italic),
            z.literal(LessonInlineType.Code),
            z.literal(LessonInlineType.Underline),
            z.literal(LessonInlineType.Crossed),
        ]),
        get children() {
            return nonEmptyArray(lessonInlineNodeSchema);
        },
    });

    // COLOR = color of the text, HIGHLIGHT = color behind the text
    const lessonInlineColorSchema = z.strictObject({
        type: z.union([
            z.literal(LessonInlineType.Color),
            z.literal(LessonInlineType.Highlight),
        ]),
        color,
        get children() {
            return nonEmptyArray(lessonInlineNodeSchema);
        },
    });

    const lessonInlineNodeSchema = z.discriminatedUnion("type", [
        lessonInlineTextSchema,
        lessonInlineLinkSchema,
        lessonInlineFormattingSchema,
        lessonInlineColorSchema,
        lessonInlineLineBreakSchema,
    ]);

    const lessonParagraphSchema = z.strictObject({
        type: z.literal(LessonBlockType.Paragraph),
        content: z.strictObject({
            children: nonEmptyArray(lessonInlineNodeSchema),
        }),
    });

    const lessonHeadingSchema = z.strictObject({
        type: z.literal(LessonBlockType.Heading),
        content: z.strictObject({
            level: lessonHeadingLevelSchema,
            children: nonEmptyArray(lessonInlineNodeSchema),
        }),
    });

    const lessonImageSchema = z.strictObject({
        type: z.literal(LessonBlockType.Image),
        content: z.strictObject({
            src: url,
            alt: z.string(), // required but may be "" (the parser outputs "" when missing)
        }),
    });

    const lessonVideoSourceSchema = z.strictObject({
        src: url,
        mimeType: z.string().nullable(),
    });

    const lessonVideoSchema = z.strictObject({
        type: z.literal(LessonBlockType.Video),
        content: z.strictObject({
            sources: nonEmptyArray(lessonVideoSourceSchema),
        }),
    });

    const lessonIframeSchema = z.strictObject({
        type: z.literal(LessonBlockType.Iframe),
        content: z.strictObject({
            src: url,
        }),
    });

    const lessonCodeBlockSchema = z.strictObject({
        type: z.literal(LessonBlockType.CodeBlock),
        content: z.strictObject({
            language: z.string().nullable(),
            code: codeBlockSchema,
        }),
    });

    const lessonListItemSchema = z.strictObject({
        get blocks() {
            return nonEmptyArray(lessonBlockSchema); // parser drops empty <li>
        },
    });

    const lessonListSchema = z.strictObject({
        type: z.literal(LessonBlockType.List),
        content: z.strictObject({
            isOrdered: z.boolean(),
            items: nonEmptyArray(lessonListItemSchema),
        }),
    });

    const lessonTableCellSchema = z.strictObject({
        isHeader: z.boolean(),
        // spans are NOT relaxed in draft: invalid values are a client bug, zod rejects
        colSpan: z.number().int().min(1).max(100),
        rowSpan: z.number().int().min(1).max(100),
        get blocks() {
            return z.array(lessonBlockSchema); // NO min(1) in either mode: empty cells are legitimate
        },
    });

    const lessonTableRowSchema = z.strictObject({
        cells: nonEmptyArray(lessonTableCellSchema),
    });

    const lessonTableSchema = z.strictObject({
        type: z.literal(LessonBlockType.Table),
        content: z.strictObject({
            caption: nonEmptyArray(lessonInlineNodeSchema).nullable(),
            rows: nonEmptyArray(lessonTableRowSchema),
        }),
    });

    const lessonBlockSchema = z.discriminatedUnion("type", [
        lessonParagraphSchema,
        lessonHeadingSchema,
        lessonImageSchema,
        lessonVideoSchema,
        lessonIframeSchema,
        lessonListSchema,
        lessonCodeBlockSchema,
        lessonTableSchema,
    ]);

    const lessonContentSchema = z.array(lessonBlockSchema);

    return {
        lessonHeadingLevelSchema,
        lessonInlineTextSchema,
        lessonInlineLineBreakSchema,
        lessonInlineLinkSchema,
        lessonInlineFormattingSchema,
        lessonInlineColorSchema,
        lessonInlineNodeSchema,
        lessonParagraphSchema,
        lessonHeadingSchema,
        lessonImageSchema,
        lessonVideoSourceSchema,
        lessonVideoSchema,
        lessonIframeSchema,
        lessonCodeBlockSchema,
        lessonListItemSchema,
        lessonListSchema,
        lessonTableCellSchema,
        lessonTableRowSchema,
        lessonTableSchema,
        lessonBlockSchema,
        lessonContentSchema,
    };
}

// Strict schemas: same export names as before, so lesson-content-types.ts
// and the existing schema tests keep working untouched.
export const {
    lessonHeadingLevelSchema,
    lessonInlineTextSchema,
    lessonInlineLineBreakSchema,
    lessonInlineLinkSchema,
    lessonInlineFormattingSchema,
    lessonInlineColorSchema,
    lessonInlineNodeSchema,
    lessonParagraphSchema,
    lessonHeadingSchema,
    lessonImageSchema,
    lessonVideoSourceSchema,
    lessonVideoSchema,
    lessonIframeSchema,
    lessonCodeBlockSchema,
    lessonListItemSchema,
    lessonListSchema,
    lessonTableCellSchema,
    lessonTableRowSchema,
    lessonTableSchema,
    lessonBlockSchema,
    lessonContentSchema,
} = buildLessonSchemas(true);

// Draft schema: only the root is needed, used before normalization.
export const lessonContentDraftSchema = buildLessonSchemas(false).lessonContentSchema;