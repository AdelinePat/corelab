export enum LessonBlockType {
    Paragraph = "PARAGRAPH",
    Heading = "HEADING",
    Image = "IMAGE",
    Video = "VIDEO",
    Iframe = "IFRAME",
    List = "LIST",
    CodeBlock = "CODE_BLOCK",
    Table = "TABLE",
}

export enum LessonInlineType {
    Text = "TEXT",
    Link = "LINK",
    Bold = "BOLD",
    Italic = "ITALIC",
    Code = "CODE",
    Underline = "UNDERLINE",
    Crossed = "CROSSED", // struck through
    Color = "COLOR", // text color: { color: "#rrggbb" }
    Highlight = "HIGHLIGHT", // background color: { color: "#rrggbb" }
    LineBreak = "LINE_BREAK",
}
