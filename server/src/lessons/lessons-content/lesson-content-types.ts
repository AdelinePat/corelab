import type { z } from "zod";
import type {
    lessonHeadingLevelSchema,
    lessonInlineFormattingSchema,
    lessonInlineColorSchema,
    lessonInlineTextSchema,
    lessonInlineLineBreakSchema,
    lessonInlineLinkSchema,
    lessonInlineNodeSchema,
    lessonParagraphSchema,
    lessonHeadingSchema,
    lessonVideoSourceSchema,
    lessonImageSchema,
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
} from "./lesson-content-schema";

export type LessonHeadingLevel = z.infer<typeof lessonHeadingLevelSchema>;
export type LessonInlineText = z.infer<typeof lessonInlineTextSchema>;
export type LessonInlineLineBreak = z.infer<typeof lessonInlineLineBreakSchema>;
export type LessonInlineLink = z.infer<typeof lessonInlineLinkSchema>;
export type LessonInlineFormatting = z.infer<
    typeof lessonInlineFormattingSchema
>;
export type LessonInlineColor = z.infer<typeof lessonInlineColorSchema>;
export type LessonInlineNode = z.infer<typeof lessonInlineNodeSchema>;

export type LessonParagraph = z.infer<typeof lessonParagraphSchema>;
export type LessonHeading = z.infer<typeof lessonHeadingSchema>;
export type LessonImage = z.infer<typeof lessonImageSchema>;
export type LessonVideoSource = z.infer<typeof lessonVideoSourceSchema>;
export type LessonVideo = z.infer<typeof lessonVideoSchema>;
export type LessonIframe = z.infer<typeof lessonIframeSchema>;
export type LessonCodeBlock = z.infer<typeof lessonCodeBlockSchema>;
export type LessonListItem = z.infer<typeof lessonListItemSchema>;
export type LessonList = z.infer<typeof lessonListSchema>;
export type LessonTableCell = z.infer<typeof lessonTableCellSchema>;
export type LessonTableRow = z.infer<typeof lessonTableRowSchema>;
export type LessonTable = z.infer<typeof lessonTableSchema>;
export type LessonBlock = z.infer<typeof lessonBlockSchema>;
export type LessonContent = z.infer<typeof lessonContentSchema>;