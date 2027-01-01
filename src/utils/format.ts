import { t, type Language } from '../i18n'

export const banglaMonths = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
]
export const banglaWeekdays = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
]

export function toBanglaNumber(value: string | number | bigint): string {
  return String(value).replace(/\d/g, (digit) => '০১২৩৪৫৬৭৮৯'[Number(digit)])
}

export function formatCurrency(paisa: number, language?: Language): string {
  const activeLanguage = language ?? (document.documentElement.lang === 'bn' ? 'bn' : 'en')
  if (!Number.isSafeInteger(paisa))
    throw new RangeError('Currency amount must be an integer number of paisa')
  const amount = BigInt(paisa)
  const negative = amount < 0n
  const absolute = negative ? -amount : amount
  const whole = absolute / 100n
  const fraction = String(absolute % 100n).padStart(2, '0')
  if (activeLanguage === 'bn') {
    return `৳ ${negative ? '-' : ''}${toBanglaNumber(whole)}.${toBanglaNumber(fraction)}`
  }
  const formattedWhole = new Intl.NumberFormat('en-BD', { maximumFractionDigits: 0 }).format(
    Number(whole),
  )
  return `৳ ${negative ? '-' : ''}${formattedWhole}.${fraction}`
}

export function formatTenthsPercent(tenths: bigint, language: Language): string {
  const negative = tenths < 0n
  const absolute = negative ? -tenths : tenths
  const whole = absolute / 10n
  const fraction = String(absolute % 10n)
  const value = `${negative ? '-' : ''}${whole}.${fraction}%`
  return language === 'bn' ? toBanglaNumber(value) : value
}

export function formatDate(date: string, language?: Language): string {
  const parsed = new Date(`${date}T12:00:00`)
  const activeLanguage = language ?? (document.documentElement.lang === 'bn' ? 'bn' : 'en')
  if (activeLanguage === 'bn')
    return `${toBanglaNumber(parsed.getDate())} ${banglaMonths[parsed.getMonth()]}`
  return new Intl.DateTimeFormat('en-BD', { day: 'numeric', month: 'short' }).format(parsed)
}

export function categoryLabel(language: Language, category: string): string {
  const labels: Record<string, Parameters<typeof t>[1]> = {
    Food: 'food',
    Travel: 'travel',
    Groceries: 'groceries',
    Bills: 'bills',
  }
  if (labels[category]) return t(language, labels[category])
  return category === 'Other' ? t(language, 'other') : category
}

export function translateMethod(language: Language, method: string): string {
  if (method === 'Cash') return t(language, 'cash')
  if (method === 'bKash' || method === 'Nagad') return method
  if (method === 'Bank transfer') return t(language, 'bankTransfer')
  return t(language, 'other')
}

export function translateCategory(language: Language, category: string): string {
  const labels: Record<string, Parameters<typeof t>[1]> = {
    Trip: 'trip',
    Home: 'homeCategory',
    Couple: 'couple',
    Family: 'family',
  }
  if (labels[category]) return t(language, labels[category])
  return category === 'Other' ? t(language, 'other') : category
}

const banglaContent: Record<string, string> = {
  'Dhaka Trip': 'ঢাকা ভ্রমণ',
  'Apartment 4B': 'অ্যাপার্টমেন্ট ৪বি',
  'Office Lunch': 'অফিস লাঞ্চ',
  'Dinner at Kacchi Bhai': 'কাচ্চি ভাইয়ে রাতের খাবার',
  'Train tickets': 'ট্রেনের টিকিট',
  'Monthly groceries': 'মাসিক মুদি',
  'Electricity bill': 'বিদ্যুৎ বিল',
}

export function translateContent(language: Language, value: string): string {
  return language === 'en' ? value : banglaContent[value] || value
}

export function sanitizePositiveAmount(value: string): string {
  const normalized = value.replace(/[^\d.]/g, '')
  const [whole = '', ...decimalParts] = normalized.split('.')
  const decimal = decimalParts.join('').slice(0, 2)
  return decimalParts.length ? `${whole}.${decimal}` : whole
}
