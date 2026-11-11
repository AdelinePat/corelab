export enum HtmlBlockType {
    Paragraph = "PARAGRAPH",
    Heading = "HEADING",
    Image = "IMAGE",
    Video = "VIDEO",
    Iframe = "IFRAME",
    List = "LIST",
    CodeBlock = "CODE_BLOCK",
    Table = "TABLE",
}

export enum HtmlInlineType {
    Text = "TEXT",
    Link = "LINK",
    Bold = "BOLD",
    Italic = "ITALIC",
    Code = "CODE",
    LineBreak = "LINE_BREAK",
}

export const LIST_ORDERED_BY_TAG = new Map<string, boolean>([
    ["ul", false],
    ["ol", true],
]);

export const HEADING_LEVELS = [1, 2, 3, 4, 5, 6] as const;
export type HtmlHeadingLevel = (typeof HEADING_LEVELS)[number];
export const HEADING_LEVEL_BY_TAG = new Map<string, HtmlHeadingLevel>(
    HEADING_LEVELS.map((level): [string, HtmlHeadingLevel] => [
        `h${level}`,
        level,
    ]),
);

export const BLOCK_TAGS: Record<HtmlBlockType, readonly string[]> = {
    [HtmlBlockType.Paragraph]: ["p"],
    [HtmlBlockType.Heading]: [...HEADING_LEVEL_BY_TAG.keys()],
    [HtmlBlockType.Image]: ["img"],
    [HtmlBlockType.Video]: ["video"],
    [HtmlBlockType.Iframe]: ["iframe"],
    [HtmlBlockType.List]: [...LIST_ORDERED_BY_TAG.keys()],
    [HtmlBlockType.CodeBlock]: ["pre"],
    [HtmlBlockType.Table]: ["table"],
};

export const INLINE_TAGS: Record<
    Exclude<HtmlInlineType, HtmlInlineType.Text>,
    readonly string[]
> = {
    [HtmlInlineType.Link]: ["a"],
    [HtmlInlineType.Bold]: ["strong", "b"],
    [HtmlInlineType.Italic]: ["em", "i"],
    [HtmlInlineType.Code]: ["code"],
    [HtmlInlineType.LineBreak]: ["br"],
};

export type HtmlInlineText = {
    type: HtmlInlineType.Text;
    text: string;
};

export type HtmlInlineLink = {
    type: HtmlInlineType.Link;
    href: string;
    children: HtmlInlineNode[];
};

export type HtmlInlineFormatting = {
    type: HtmlInlineType.Bold | HtmlInlineType.Italic | HtmlInlineType.Code;
    children: HtmlInlineNode[];
};

export type HtmlInlineLineBreak = {
    type: HtmlInlineType.LineBreak;
};

export type HtmlInlineNode =
    | HtmlInlineText
    | HtmlInlineLink
    | HtmlInlineFormatting
    | HtmlInlineLineBreak;

export type HtmlParagraph = {
    type: HtmlBlockType.Paragraph;
    content: { children: HtmlInlineNode[] };
};
export type HtmlHeading = {
    type: HtmlBlockType.Heading;
    content: { level: HtmlHeadingLevel; children: HtmlInlineNode[] };
};
export type HtmlImage = {
    type: HtmlBlockType.Image;
    content: { src: string; alt: string };
};

export type HtmlVideoSource = {
    src: string;
    mimeType: string | null;
};

export type HtmlVideo = {
    type: HtmlBlockType.Video;
    content: {
        sources: HtmlVideoSource[];
    };
};

export type HtmlListItem = {
    blocks: HtmlBlockNode[];
}; // nested lists, images...

export type HtmlList = {
    type: HtmlBlockType.List;
    content: { isOrdered: boolean; items: HtmlListItem[] };
};

export type HtmlIFrame = {
    type: HtmlBlockType.Iframe;
    content: { src: string };
};

export type HtmlCodeBlock = {
    type: HtmlBlockType.CodeBlock;
    content: { language: string | null; code: string };
};

// table types
export type HtmlTableCell = {
    isHeader: boolean; // th → true, td → false
    colSpan: number; // default 1
    rowSpan: number; // default 1
    blocks: HtmlBlockNode[];
};
export type HtmlTableRow = { cells: HtmlTableCell[] };

export type HtmlTable = {
    type: HtmlBlockType.Table;
    content: { caption: HtmlInlineNode[] | null; rows: HtmlTableRow[] };
};

export type HtmlBlockNode =
    | HtmlParagraph
    | HtmlHeading
    | HtmlImage
    | HtmlVideo
    | HtmlList
    | HtmlCodeBlock
    | HtmlTable
    | HtmlIFrame;

export type HtmlDocument = HtmlBlockNode[];
