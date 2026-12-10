import { describe, expect, it } from 'vitest'
import { parseCsv } from '../../src/import/csv.js'

describe('parseCsv', () => {
  it('parses quoted fields, escaped quotes and CRLF', () => {
    const parsed = parseCsv('id,name\r\n1,"Baze, de date"\r\n2,"say ""hi"""\r\n')
    expect(parsed.issues).toEqual([])
    expect(parsed.rows).toEqual([
      { id: '1', name: 'Baze, de date' },
      { id: '2', name: 'say "hi"' }
    ])
  })

  it('ignores a byte order mark and blank lines', () => {
    expect(parseCsv('﻿id\n\n1\n').rows).toEqual([{ id: '1' }])
  })

  it('reports rows with the wrong number of columns', () => {
    const parsed = parseCsv('a,b\n1,2\n3\n')
    expect(parsed.rows).toHaveLength(1)
    expect(parsed.issues).toEqual(['row 3 has 1 columns, expected 2'])
  })

  it('reports an unterminated quote', () => {
    expect(parseCsv('a\n"open\n').issues).toContain('unterminated quoted field')
  })

  it('reports an empty file', () => {
    expect(parseCsv('').issues).toEqual(['missing header row'])
  })
})
