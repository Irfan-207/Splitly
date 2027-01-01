export function toEnglishPdfText(value: string): string {
  return (
    value
      .replace(/[^\x20-\x7E]+/g, ' [non-English text] ')
      .replace(/\s+/g, ' ')
      .trim() || 'Unnamed item'
  )
}
