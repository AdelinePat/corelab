import { describe, it, expect } from 'vitest'
import { filterSlashItems, SLASH_ITEMS } from './slash-items'

const ids = (query: string) => filterSlashItems(SLASH_ITEMS, query).map((item) => item.id)

describe('filterSlashItems', () => {
  it('should offer everything right after the "/"', () => {
    expect(ids('')).toHaveLength(SLASH_ITEMS.length)
  })

  it('should find items by their title, whatever the case', () => {
    expect(ids('HEAD')).toEqual(['heading1', 'heading2', 'heading3'])
  })

  it('should find items by a keyword, in English or in French', () => {
    expect(ids('tableau')).toEqual(['table'])
    expect(ids('liste')).toEqual(['bulletList', 'orderedList'])
  })

  it('should find nothing for an unknown word', () => {
    expect(ids('zzz')).toEqual([])
  })
})
