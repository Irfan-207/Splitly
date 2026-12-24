import { Landmark, Plane, ReceiptText, ShoppingBag, Utensils } from 'lucide-react'

export function CategoryIcon({ category }: { category: string }) {
  if (category === 'Travel') return <Plane size={20} />
  if (category === 'Groceries') return <ShoppingBag size={20} />
  if (category === 'Bills') return <Landmark size={20} />
  if (category === 'Food') return <Utensils size={20} />
  return <ReceiptText size={20} />
}
