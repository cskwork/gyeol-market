export function formatKrw(amount: number): string {
  return amount.toLocaleString('ko-KR') + '원'
}

/** ISO timestamp to "2026년 12월 1일" in the visitor's time zone. */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })
}
