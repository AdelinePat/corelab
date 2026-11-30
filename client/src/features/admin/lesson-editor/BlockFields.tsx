import type { ReactNode } from 'react'
import { Button } from '@/components/Button'
import { Blocks } from '@/features/lessons/LessonContent'
import {
  addTableColumn,
  addTableRow,
  removeTableColumn,
  removeTableRow,
  type EditableBlock,
} from './block-editing'

const INPUT = 'w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-sm'

// the inputs of ONE block. onChange gets the whole changed block (a NEW object)
export function BlockFields({ block, onChange }: { block: EditableBlock; onChange: (block: EditableBlock) => void }) {
  switch (block.kind) {
    case 'paragraph':
      return (
        <Field label="Text">
          <textarea
            rows={4}
            value={block.text}
            onChange={(event) => onChange({ ...block, text: event.target.value })}
            className={INPUT}
          />
        </Field>
      )
    case 'heading':
      return (
        <div className="flex flex-wrap gap-3">
          <Field label="Level">
            <select
              value={block.level}
              onChange={(event) => onChange({ ...block, level: Number(event.target.value) as typeof block.level })}
              className="h-10 rounded-md border border-slate-400 bg-white px-2 text-sm"
            >
              {[1, 2, 3, 4, 5, 6].map((level) => (
                <option key={level} value={level}>
                  H{level}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Title" grow>
            <input value={block.text} onChange={(event) => onChange({ ...block, text: event.target.value })} className={INPUT} />
          </Field>
        </div>
      )
    case 'list':
      return (
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={block.isOrdered}
              onChange={() => onChange({ ...block, isOrdered: !block.isOrdered })}
              className="h-4 w-4 accent-primary"
            />
            Numbered list (1, 2, 3…)
          </label>
          <Field label="Items, one per line">
            <textarea
              rows={5}
              value={block.text}
              onChange={(event) => onChange({ ...block, text: event.target.value })}
              className={INPUT}
            />
          </Field>
        </div>
      )
    case 'code':
      return (
        <div className="flex flex-col gap-2">
          <Field label="Language (optional, e.g. php)">
            <input
              value={block.language}
              onChange={(event) => onChange({ ...block, language: event.target.value })}
              className={`${INPUT} max-w-xs`}
            />
          </Field>
          <Field label="Code">
            <textarea
              rows={6}
              spellCheck={false}
              value={block.code}
              onChange={(event) => onChange({ ...block, code: event.target.value })}
              className={`${INPUT} font-mono`}
            />
          </Field>
        </div>
      )
    case 'image':
      return (
        <div className="flex flex-col gap-2">
          <Field label="Image address (https://…)">
            <input
              type="url"
              value={block.src}
              onChange={(event) => onChange({ ...block, src: event.target.value })}
              className={INPUT}
            />
          </Field>
          <Field label="Description for screen readers (what the image shows)">
            <input value={block.alt} onChange={(event) => onChange({ ...block, alt: event.target.value })} className={INPUT} />
          </Field>
        </div>
      )
    case 'video':
    case 'iframe':
      return (
        <Field label={block.kind === 'video' ? 'Video address (https://…)' : 'Page to embed (https://…)'}>
          <input
            type="url"
            value={block.src}
            onChange={(event) => onChange({ ...block, src: event.target.value })}
            className={INPUT}
          />
        </Field>
      )
    case 'table':
      return (
        <div className="flex flex-col gap-2">
          <Field label="Caption (optional)">
            <input
              value={block.caption}
              onChange={(event) => onChange({ ...block, caption: event.target.value })}
              className={INPUT}
            />
          </Field>
          <div className="overflow-x-auto">
            <table className="text-sm">
              <tbody>
                {block.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex} className="p-1">
                        <input
                          aria-label={`Row ${rowIndex + 1}, cell ${cellIndex + 1}${cell.isHeader ? ' (header)' : ''}`}
                          value={cell.text}
                          onChange={(event) =>
                            onChange({
                              ...block,
                              rows: block.rows.map((r, ri) =>
                                ri !== rowIndex ? r : r.map((c, ci) => (ci !== cellIndex ? c : { ...c, text: event.target.value })),
                              ),
                            })
                          }
                          className={`w-40 rounded-md border border-slate-400 px-2 py-1 ${cell.isHeader ? 'bg-slate-100 font-medium' : 'bg-white'}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" className="px-2 py-1" onClick={() => onChange(addTableRow(block))}>
              + Row
            </Button>
            <Button variant="secondary" className="px-2 py-1" onClick={() => onChange(removeTableRow(block))}>
              − Row
            </Button>
            <Button variant="secondary" className="px-2 py-1" onClick={() => onChange(addTableColumn(block))}>
              + Column
            </Button>
            <Button variant="secondary" className="px-2 py-1" onClick={() => onChange(removeTableColumn(block))}>
              − Column
            </Button>
          </div>
        </div>
      )
    case 'raw':
      return (
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-slate-600">
            This part of the imported lesson cannot be changed here (nested list, merged cells or several video sources). It
            is kept as it is: you can move it or delete it.
          </p>
          <div className="rounded-md border border-dashed border-slate-300 p-3">
            <Blocks blocks={[block.block]} />
          </div>
        </div>
      )
  }
}

function Field({ label, grow, children }: { label: string; grow?: boolean; children: ReactNode }) {
  return (
    <label className={`flex flex-col gap-1 text-sm ${grow ? 'min-w-48 flex-1' : ''}`}>
      <span className="font-medium">{label}</span>
      {children}
    </label>
  )
}
