export enum HtmlBlockType {
  PARAGRAPH = 'PARAGRAPH',
  HEADING = 'HEADING',
  IMAGE = 'IMAGE',
  VIDEO = 'VIDEO',
  LIST = 'LIST',
  TABLE = 'TABLE',
  CODE_BLOCK = 'CODE_BLOCK',
  CONTAINER = 'CONTAINER',
}

export enum HtmlInlineType {
  TEXT = 'TEXT',
  LINK = 'LINK',
  BOLD = 'BOLD',
  ITALIC = 'ITALIC',
  CODE = 'CODE',
}

export type HtmlInlineText = {
  type: HtmlInlineType.TEXT;
  text: string;
};

export type HtmlInlineLink = {
  type: HtmlInlineType.LINK;
  href: string;
  children: HtmlInlineNode[];
};

export type HtmlInlineFormatting = {
  type: HtmlInlineType.BOLD | HtmlInlineType.ITALIC | HtmlInlineType.CODE;
  children: HtmlInlineNode[];
};

export type HtmlInlineNode = HtmlInlineText | HtmlInlineLink | HtmlInlineFormatting;

export type HtmlBlockContent = {
  text?: string;
  src?: string;
  alt?: string;
  level?: number;
  children?: HtmlInlineNode[];
  items?: HtmlInlineNode[][];
};

export type HtmlBlockNode = {
  type: HtmlBlockType;
  content: HtmlBlockContent;
};

export type HtmlParagraph = Omit<HtmlBlockNode, 'type' | 'content'> & {
  type: HtmlBlockType.PARAGRAPH;
  content: {
    children: HtmlInlineNode[];
  };
};

export type HtmlHeading = Omit<HtmlBlockNode, 'type' | 'content'> & {
  type: HtmlBlockType.HEADING;
  content: {
    level: number;
    children: HtmlInlineNode[];
  };
};

export type HtmlImage = Omit<HtmlBlockNode, 'type' | 'content'> & {
  type: HtmlBlockType.IMAGE;
  content: {
    src: string;
    alt: string;
  };
};

export type HtmlVideo = Omit<HtmlBlockNode, 'type' | 'content'> & {
  type: HtmlBlockType.VIDEO;
  content: {
    src: string;
  };
};

export type HtmlList = Omit<HtmlBlockNode, 'type' | 'content'> & {
  type: HtmlBlockType.LIST;
  content: {
    items: HtmlInlineNode[][];
  };
};

export type HtmlTable = Omit<HtmlBlockNode, 'type'> & {
  type: HtmlBlockType.TABLE;
};

export type HtmlCodeBlock = Omit<HtmlBlockNode, 'type'> & {
  type: HtmlBlockType.CODE_BLOCK;
};

export type HtmlContainer = Omit<HtmlBlockNode, 'type'> & {
  type: HtmlBlockType.CONTAINER;
};

export type HtmlDocumentNode =
  | HtmlParagraph
  | HtmlHeading
  | HtmlImage
  | HtmlVideo
  | HtmlList
  | HtmlTable
  | HtmlCodeBlock
  | HtmlContainer;

export type HtmlDocument = HtmlDocumentNode[];
