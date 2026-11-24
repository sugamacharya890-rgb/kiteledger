import { describe, expect, it } from 'vitest'
import { buildXlsx, crc32, paisaDecimal } from './xlsx'

describe('xlsx', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })

  it('writes paisa as an exact decimal', () => {
    expect(paisaDecimal(123456)).toBe('1234.56')
    expect(paisaDecimal(5)).toBe('0.05')
    expect(paisaDecimal(-5)).toBe('-0.05')
    expect(paisaDecimal(0)).toBe('0.00')
    expect(paisaDecimal(10 ** 13)).toBe('100000000000.00')
  })

  it('is a ZIP with one worksheet part per sheet', () => {
    const bytes = buildXlsx([
      { name: 'Outlets', rows: [['Code', 'Today (Rs)'], ['KTM', { paisa: 123456 }]] },
      { name: 'Bad/name?', rows: [['A & B <c>']] },
    ])
    const view = new DataView(bytes.buffer)
    expect(view.getUint32(0, true)).toBe(0x04034b50) // local file header
    expect(view.getUint32(bytes.length - 22, true)).toBe(0x06054b50) // end of central directory
    expect(view.getUint16(bytes.length - 22 + 10, true)).toBe(7) // 5 package parts + 2 sheets
    const text = new TextDecoder().decode(bytes)
    expect(text).toContain('<v>1234.56</v>')
    expect(text).toContain('A &amp; B &lt;c&gt;')
    expect(text).toContain('name="Bad name"')
  })
})
