// import { z } from "zod";
// import { sanitizeUrl } from "./lesson-content-url"; // adjust to wherever you extracted it
// import { LessonBlockType,  LessonInlineType} from "./lesson-content-enum";
// import { HEADING_LEVELS } from "./lesson-content-const";

// const lessonUrlSchema = z.string().refine((url) => sanitizeUrl(url) !== null, {
//     message: "Invalid or unsafe URL",
// });

// export const lessonHeadingLevelSchema = z.literal(HEADING_LEVELS);

// export const lessonInlineTextSchema = z.strictObject({
//     type: z.literal(LessonInlineType.Text),
//     text: z.string(),
// });

// export const lessonInlineLineBreakSchema = z.strictObject({
//     type: z.literal(LessonInlineType.LineBreak),
// });

// export const lessonInlineLinkSchema = z.strictObject({
//     type: z.literal(LessonInlineType.Link),
//     href: lessonUrlSchema,
//     get children() {
//         return z.array(lessonInlineNodeSchema).min(1); // parser never emits an empty link
//     },
// });

// export const lessonInlineFormattingSchema = z.strictObject({
//     type: z.union([
//         z.literal(LessonInlineType.Bold),
//         z.literal(LessonInlineType.Italic),
//         z.literal(LessonInlineType.Code),
//     ]),
//     get children() {
//         return z.array(lessonInlineNodeSchema).min(1);
//     },
// });

// export const lessonInlineNodeSchema = z.discriminatedUnion("type", [
//     lessonInlineTextSchema,
//     lessonInlineLinkSchema,
//     lessonInlineFormattingSchema,
//     lessonInlineLineBreakSchema,
// ]);

// export const lessonParagraphSchema = z.strictObject({
//     type: z.literal(LessonBlockType.Paragraph),
//     content: z.strictObject({
//         children: z.array(lessonInlineNodeSchema).min(1),
//     }),
// });

// export const lessonHeadingSchema = z.strictObject({
//     type: z.literal(LessonBlockType.Heading),
//     content: z.strictObject({
//         level: lessonHeadingLevelSchema,
//         children: z.array(lessonInlineNodeSchema).min(1),
//     }),
// });

// export const lessonImageSchema = z.strictObject({
//     type: z.literal(LessonBlockType.Image),
//     content: z.strictObject({
//         src: lessonUrlSchema,
//         alt: z.string(), // required but may be "" (the parser outputs "" when missing)
//     }),
// });

// export const lessonVideoSourceSchema = z.strictObject({
//     src: lessonUrlSchema,
//     mimeType: z.string().nullable(),
// });

// export const lessonVideoSchema = z.strictObject({
//     type: z.literal(LessonBlockType.Video),
//     content: z.strictObject({
//         sources: z.array(lessonVideoSourceSchema).min(1),
//     }),
// });

// export const lessonIframeSchema = z.strictObject({
//     type: z.literal(LessonBlockType.Iframe),
//     content: z.strictObject({
//         src: lessonUrlSchema,
//     }),
// });

// export const lessonCodeBlockSchema = z.strictObject({
//     type: z.literal(LessonBlockType.CodeBlock),
//     content: z.strictObject({
//         language: z.string().nullable(),
//         code: z.string().min(1),
//     }),
// });

// export const lessonListItemSchema = z.strictObject({
//     get blocks() {
//         return z.array(lessonBlockSchema).min(1); // parser drops empty <li>
//     },
// });

// export const lessonListSchema = z.strictObject({
//     type: z.literal(LessonBlockType.List),
//     content: z.strictObject({
//         isOrdered: z.boolean(),
//         items: z.array(lessonListItemSchema).min(1),
//     }),
// });

// export const lessonTableCellSchema = z.strictObject({
//     isHeader: z.boolean(),
//     colSpan: z.number().int().min(1).max(100),
//     rowSpan: z.number().int().min(1).max(100),
//     get blocks() {
//         return z.array(lessonBlockSchema); // NO .min(1): empty cells are legitimate
//     },
// });

// export const lessonTableRowSchema = z.strictObject({
//     cells: z.array(lessonTableCellSchema).min(1),
// });

// export const lessonTableSchema = z.strictObject({
//     type: z.literal(LessonBlockType.Table),
//     content: z.strictObject({
//         caption: z.array(lessonInlineNodeSchema).min(1).nullable(),
//         rows: z.array(lessonTableRowSchema).min(1),
//     }),
// });

// export const lessonBlockSchema = z.discriminatedUnion("type", [
//     lessonParagraphSchema,
//     lessonHeadingSchema,
//     lessonImageSchema,
//     lessonVideoSchema,
//     lessonIframeSchema,
//     lessonListSchema,
//     lessonCodeBlockSchema,
//     lessonTableSchema,
// ]);

// export const lessonContentSchema = z.array(lessonBlockSchema);

import { z } from "zod";
import { sanitizeUrl } from "./lesson-content-url";
import { LessonBlockType, LessonInlineType } from "./lesson-content-enum";
import { HEADING_LEVELS } from "./lesson-content-const";

const safeUrlSchema = z.string().refine((url) => sanitizeUrl(url) !== null, {
    message: "Invalid or unsafe URL",
});

/**
 * strict = true  -> what is stored in Mongo (non-empty arrays, safe URLs)
 * strict = false -> what the editor may send before normalization
 *                   (empty arrays allowed, URLs are plain strings)
 *
 * Those are the only three differences, everything else is shared.
 */
function buildLessonSchemas(strict: boolean) {
    const url = strict ? safeUrlSchema : z.string();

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
        ]),
        get children() {
            return nonEmptyArray(lessonInlineNodeSchema);
        },
    });

    const lessonInlineNodeSchema = z.discriminatedUnion("type", [
        lessonInlineTextSchema,
        lessonInlineLinkSchema,
        lessonInlineFormattingSchema,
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