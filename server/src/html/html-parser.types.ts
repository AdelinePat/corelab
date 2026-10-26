// Inline nodes: represent text, links, formatting, etc. inside blocks
export type HtmlInlineNode =
  | { type: 'text'; text: string }
  | { type: 'link'; href: string; children: HtmlInlineNode[] };

// Block nodes: main structure of the lesson document
export type HtmlBlockNode =
  | { type: 'paragraph'; children: HtmlInlineNode[] }
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; children: HtmlInlineNode[] }
  | { type: 'image'; src: string; alt: string }
  | { type: 'video'; src: string };

// Final document AST structure returned by the parser
export type HtmlDocument = HtmlBlockNode[];