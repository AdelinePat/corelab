import { Fragment } from 'react';
import type { InlineNode, LessonBlock } from '@/types/lesson-content';

// the server only stores "#rrggbb": checked again here, so a style can never get anything else
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
function safeColor(color: string): string | undefined {
    return HEX_COLOR.test(color) ? color : undefined;
}

// Shows the lesson blocks as React elements, one by one.
// Never dangerouslySetInnerHTML: the content can only be the block types
// below, so no script from an imported lesson can run in the page.

function Inline({ nodes }: { nodes: InlineNode[] }) {
    return (
        <>
            {nodes.map((node, index) => {
                switch (node.type) {
                    case 'TEXT':
                        return <Fragment key={index}>{node.text}</Fragment>; // plain text, no extra tag
                    case 'LINE_BREAK':
                        return <br key={index} />;
                    case 'BOLD':
                        return (
                            <strong key={index}>
                                <Inline nodes={node.children} />
                            </strong>
                        );
                    case 'ITALIC':
                        return (
                            <em key={index}>
                                <Inline nodes={node.children} />
                            </em>
                        );
                    case 'UNDERLINE':
                        return (
                            <u key={index}>
                                <Inline nodes={node.children} />
                            </u>
                        );
                    case 'CROSSED':
                        return (
                            <s key={index}>
                                <Inline nodes={node.children} />
                            </s>
                        );
                    case 'COLOR':
                        return (
                            <span key={index} style={{ color: safeColor(node.color) }}>
                                <Inline nodes={node.children} />
                            </span>
                        );
                    case 'HIGHLIGHT':
                        return (
                            <mark
                                key={index}
                                className="rounded-sm px-0.5 text-inherit"
                                style={{ backgroundColor: safeColor(node.color) }}
                            >
                                <Inline nodes={node.children} />
                            </mark>
                        );
                    case 'CODE':
                        return (
                            <code
                                key={index}
                                className="rounded bg-slate-100 px-1 py-0.5 font-mono text-sm"
                            >
                                <Inline nodes={node.children} />
                            </code>
                        );
                    case 'LINK':
                        return (
                            // new tab, without giving the other site access to this page
                            <a
                                key={index}
                                href={node.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary underline"
                            >
                                <Inline nodes={node.children} />
                            </a>
                        );
                    default:
                        return null; // a type this version does not know yet: skip it
                }
            })}
        </>
    );
}

const HEADING_CLASSES = [
    'text-3xl',
    'text-2xl',
    'text-xl',
    'text-lg',
    'text-base',
    'text-base',
];

function Block({ block }: { block: LessonBlock }) {
    switch (block.type) {
        case 'PARAGRAPH':
            return (
                <p className="leading-7">
                    <Inline nodes={block.content.children} />
                </p>
            );
        case 'HEADING': {
            const Tag = `h${block.content.level}` as const;
            return (
                <Tag
                    className={`mt-4 font-semibold ${HEADING_CLASSES[block.content.level - 1]}`}
                >
                    <Inline nodes={block.content.children} />
                </Tag>
            );
        }
        case 'IMAGE':
            return (
                <img
                    src={block.content.src}
                    alt={block.content.alt}
                    loading="lazy"
                    className="max-w-full rounded-md"
                />
            );
        case 'VIDEO':
            return (
                <video controls className="w-full rounded-md">
                    {block.content.sources.map((source) => (
                        <source
                            key={source.src}
                            src={source.src}
                            type={source.mimeType ?? undefined}
                        />
                    ))}
                </video>
            );
        case 'IFRAME':
            return (
                <iframe
                    src={block.content.src}
                    title="Embedded content"
                    sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="aspect-video w-full rounded-md border border-slate-200"
                />
            );
        case 'LIST': {
            const Tag = block.content.isOrdered ? 'ol' : 'ul';
            return (
                <Tag
                    className={`flex flex-col gap-1 pl-6 ${block.content.isOrdered ? 'list-decimal' : 'list-disc'}`}
                >
                    {block.content.items.map((item, index) => (
                        <li key={index}>
                            <Blocks blocks={item.blocks} />
                        </li>
                    ))}
                </Tag>
            );
        }
        case 'CODE_BLOCK':
            return (
                <pre className="overflow-x-auto rounded-md bg-slate-900 p-4 text-sm text-slate-100">
                    <code>{block.content.code}</code>
                </pre>
            );
        case 'TABLE':
            return (
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-sm">
                        {block.content.caption && (
                            <caption className="mb-2 text-left font-medium">
                                <Inline nodes={block.content.caption} />
                            </caption>
                        )}
                        <tbody>
                            {block.content.rows.map((row, rowIndex) => (
                                <tr key={rowIndex}>
                                    {row.cells.map((cell, cellIndex) => {
                                        const Cell = cell.isHeader
                                            ? 'th'
                                            : 'td';
                                        return (
                                            <Cell
                                                key={cellIndex}
                                                colSpan={cell.colSpan}
                                                rowSpan={cell.rowSpan}
                                                className={`border border-slate-300 p-2 text-left align-top ${cell.isHeader ? 'bg-slate-100 font-semibold' : ''}`}
                                            >
                                                <Blocks blocks={cell.blocks} />
                                            </Cell>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            );
        default:
            return null;
    }
}

export function Blocks({ blocks }: { blocks: LessonBlock[] }) {
    return (
        <div className="flex flex-col gap-4">
            {blocks.map((block, index) => (
                <Block key={index} block={block} />
            ))}
        </div>
    );
}
