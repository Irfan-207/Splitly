import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { vi } from 'vitest'
import { toEnglishPdfText } from '../src/lib/pdfText'
import { createMonthlyStatementPdf } from '../src/lib/monthlyStatementPdf'
import { summarizeMonth } from '../src/utils/financial'

describe('toEnglishPdfText', () => {
  it('replaces Bangla conjunct text instead of exporting unshaped glyphs', () => {
    expect(toEnglishPdfText('ক্ষ Dhaka')).toBe('[non-English text] Dhaka')
  })

  it('returns a useful English fallback for content without ASCII text', () => {
    expect(toEnglishPdfText('বাংলা')).toBe('[non-English text]')
    expect(toEnglishPdfText('')).toBe('Unnamed item')
  })

  it('creates a PDF with the embedded Unicode font', async () => {
    const font = readFileSync(
      new URL('../src/assets/fonts/NotoSansBengali-Regular.ttf', import.meta.url),
    )
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(font)),
    )

    try {
      const pdf = await createMonthlyStatementPdf(summarizeMonth([], '2027-01'), [])
      const content = await pdf.text()
      expect(content).toContain('%PDF-')
      expect(content).toContain('NotoSansBengali')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
