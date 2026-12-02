import type { SlashItem } from './slash-items'

export type SlashMenuProps = { items: SlashItem[]; selected: number; onPick: (item: SlashItem) => void }

// the small menu under the "/": a list of buttons, the selected one highlighted
export function SlashMenu({ items, selected, onPick }: SlashMenuProps) {
  return (
    <div className="w-64 rounded-md border border-slate-300 bg-white p-1 text-sm shadow-lg" role="listbox" aria-label="Insert a block">
      {items.length === 0 ? (
        <p className="px-2 py-1 text-slate-500">No block with this name</p>
      ) : (
        items.map((item, index) => (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={index === selected}
            // mousedown: pick before the editor loses the focus
            onMouseDown={(event) => {
              event.preventDefault()
              onPick(item)
            }}
            className={`flex w-full flex-col rounded px-2 py-1 text-left ${index === selected ? 'bg-sky/40' : 'hover:bg-slate-100'}`}
          >
            <span className="font-medium">{item.title}</span>
            <span className="text-xs text-slate-500">{item.hint}</span>
          </button>
        ))
      )}
    </div>
  )
}

