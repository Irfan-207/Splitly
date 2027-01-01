import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import type { Language } from '../../i18n'
import { t } from '../../i18n'
import { banglaMonths, formatCurrency, toBanglaNumber } from '../../utils/format'

type SpendingChartProps = {
  data: { day: number; amount: number }[]
  daysInMonth: number
  dark: boolean
  language: Language
  selectedMonth: Date
}

export default function SpendingChart({
  data,
  daysInMonth,
  dark,
  language,
  selectedMonth,
}: SpendingChartProps) {
  const currency = (amount: number) => formatCurrency(amount, language)

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart accessibilityLayer data={data} margin={{ top: 8, right: 4, bottom: 0, left: -18 }}>
        <defs>
          <linearGradient id="sp" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#15966d" stopOpacity={0.3} />
            <stop offset="95%" stopColor="#15966d" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid
          stroke={dark ? '#303a34' : '#edf1ee'}
          strokeDasharray="3 5"
          vertical={false}
        />
        <XAxis
          dataKey="day"
          axisLine={false}
          tickLine={false}
          tick={{ fill: dark ? '#a8b5ad' : '#8b978f', fontSize: 10 }}
          tickFormatter={(day) =>
            language === 'bn' ? toBanglaNumber(String(day ?? '')) : String(day ?? '')
          }
          interval={Math.max(Math.floor(daysInMonth / 6) - 1, 0)}
          minTickGap={12}
        />
        <Tooltip
          cursor={{ stroke: '#15966d', strokeWidth: 1, strokeDasharray: '3 3' }}
          contentStyle={{
            backgroundColor: dark ? '#1b211e' : '#fff',
            borderColor: dark ? '#303a34' : '#e5ebe7',
            color: dark ? '#edf5f0' : '#18211d',
          }}
          labelStyle={{ color: dark ? '#edf5f0' : '#18211d' }}
          formatter={(value) => [currency(Number(value ?? 0)), t(language, 'spent')]}
          labelFormatter={(day) =>
            language === 'bn'
              ? `${toBanglaNumber(String(day ?? ''))} ${banglaMonths[selectedMonth.getMonth()]}`
              : `${String(day ?? '')} ${new Intl.DateTimeFormat('en-BD', { month: 'short' }).format(selectedMonth)}`
          }
        />
        <Area
          type="monotone"
          dataKey="amount"
          stroke="#15966d"
          fill="url(#sp)"
          strokeWidth={3}
          activeDot={{ r: 5, fill: '#15966d', stroke: '#fff', strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
