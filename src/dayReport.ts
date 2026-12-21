import type { BusinessDay } from './businessDay'
import { balances } from './debts'
import { completed } from './history'
import { reportFor } from './reports'
import { bill, playingMinutes } from './session'
import { workbook } from './workbook'

// Limit the workbook to this shift, even if two shifts opened on the same date.
export function dayReport(day: BusinessDay) {
  if (!day.closedAt) throw new Error('Day still open')
  const { sales, collected, repaid, outstanding } = reportFor([day], { from: '', to: '' })
  const sessions = day.sessions.filter(completed).sort((a,b) => +a.startTime - +b.startTime)
  const debts = balances(day.openingBalances, day.entries)
  const entries = day.entries ?? []
  return workbook([
    {
      name: 'الملخص', columns: ['JUE-GO · يوم العمل', 'القيمة · ل.س'], widths: [38, 28],
      rows: [
        ['فتح يوم العمل', day.openedAt], ['إغلاق يوم العمل', day.closedAt],
        ['الجلسات المكتملة', sessions.length],
        ['مبيعات PS4 بعد الخصم', sales.PS4], ['مبيعات PS5 بعد الخصم', sales.PS5],
        ['الخصومات', sessions.reduce((sum, s) => sum + s.discount, 0)],
        ['الإضافات', sales.extras], ['السناكات', sales.snacks],
        ['إجمالي المبيعات بعد الخصم', sales.PS4 + sales.PS5 + sales.snacks + sales.extras],
        ['المبيعات النقدية', collected - repaid], ['تسديد الديون', repaid],
        ['إجمالي المقبوضات', collected],
        ['ديون أول اليوم', (day.openingBalances ?? []).reduce((sum, b) => sum + b.amount, 0)],
        ['ديون جديدة', entries.reduce((sum, e) => sum + (e.kind === 'charge' ? e.amount : 0), 0)],
        ['الديون المتبقية', outstanding],
      ],
    },
    {
      name: 'الجلسات', widths: [11,12,12,24,24,15,15,16,14,15,15,18,14,26],
      columns: ['الشاشة','الجهاز','القبضات','البداية','النهاية','التوقف','وقت اللعب','سعر الساعة','الخصم','بعد الخصم','إضافات','الإجمالي','الدفع','الزبون'],
      rows: sessions.map(s => [s.screenNumber, s.consoleType, s.controllers, s.startTime, s.endTime,
        { minutes: (s.pausedMs ?? 0) / 60000 }, { minutes: playingMinutes(s, s.endTime) },
        s.hourlyRate, s.discount, s.finalAmount, s.extraDebt ?? 0, bill(s), s.debtor ? 'دين' : 'نقداً', s.debtor ?? '']),
    },
    {
      name: 'السناكات', columns: ['الوقت','المنتج','الكمية','سعر القطعة','الإجمالي','الدفع','الزبون'], widths: [24,28,12,16,16,14,26],
      rows: (day.sales ?? []).flatMap(s => s.lines.map(l => [s.at, l.name, l.quantity, l.price,
        l.price * l.quantity, s.customer ? 'دين' : 'نقداً', s.customer ?? ''])),
    },
    {
      name: 'حركة الديون', columns: ['الوقت','الزبون','الحركة','المبلغ'], widths: [24,28,18,18],
      rows: entries.map(e => [e.at, e.name, e.kind === 'charge' ? 'دين' : 'تسديد', e.amount]),
    },
    {
      name: 'الديون المتبقية', columns: ['الزبون','الرصيد · ل.س'], widths: [30,22],
      rows: debts.map(b => [b.name, b.amount]),
    },
  ])
}
