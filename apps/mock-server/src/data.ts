const at = '2026-12-28T08:00:00Z';
const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString();
export const party = { alias: 'تاجر #4821', role: 'TRADER', region: 'ريف دمشق', membershipTier: 'GOLD' };
export const user = { id: 'u_1', role: 'FARMER', fullName: 'مستخدم تجريبي', phone: '+963900000001', email: 'farmer@example.test', alias: 'فلاح #1032', region: 'ريف دمشق', status: 'ACTIVE', kycStatus: 'APPROVED', membership: { planCode: 'FARMER_BASIC', expiresAt: '2027-12-01T00:00:00Z' }, createdAt: at };
export const file = { id: 'f_1', url: 'https://mock.local/f_1.jpg', mimeType: 'image/jpeg', sizeBytes: 183422 };
export const listing = { id: 'l_1', title: 'شعير علف', description: 'شعير', categoryId: 'c_1', categoryName: 'شعير', quantity: 20000, availableQuantity: 18000, unit: 'KG', unitPriceSyp: 60, minOrderQuantity: 500, region: 'ريف دمشق', images: [file.url], paymentOptions: { cash: true, credit: { enabled: true, termsDays: [30, 60, 90] } }, depositPercent: 10, isPromoted: false, status: 'ACTIVE', rejectionReason: null, seller: party, createdAt: at };

// o_1 نقدي و o_2 دين. الطلب يتقدّم خطوة كل 10 ثوانٍ منذ تشغيل السيرفر
const started = Date.now();
const cash = ['PENDING_SELLER', 'ACCEPTED', 'AWAITING_PAYMENT', 'FUNDED', 'DELIVERED', 'COMPLETED'];
const credit = [...cash.slice(0, 3), 'AWAITING_CONTRACT', ...cash.slice(3)];
export function order(id = 'o_1', status?: string) {
  const isCredit = id === 'o_2', flow = isCredit ? credit : cash;
  const now = status ?? flow[Math.min(Math.floor((Date.now() - started) / 10000), flow.length - 1)];
  const reached = flow.includes(now) ? flow.slice(0, flow.indexOf(now) + 1) : ['PENDING_SELLER', now];
  return { id, reference: isCredit ? 'ORD-2026-000124' : 'ORD-2026-000123', listing: { id: 'l_1', title: 'شعير علف', unit: 'KG' }, counterparty: party, myRole: 'BUYER', quantity: 1000, unitPriceSyp: 60, subtotalSyp: 60000, depositSyp: 6000, commissionSyp: null, paymentMode: isCredit ? 'CREDIT' : 'CASH', deliveryMethod: 'PICKUP', note: null, status: now, contractId: isCredit && ['FUNDED', 'DELIVERED', 'COMPLETED'].includes(now) ? 'k_1' : null, timeline: reached.map(s => ({ status: s, at, note: null })), createdAt: at, expiresAt: day(1), cancelDeadlineAt: '2026-12-28T09:00:00Z', fx: null };
}
export const installments = [
  { id: 'i_1', seq: 1, dueDate: day(-10), amountSyp: 28620, paidSyp: 0, status: 'OVERDUE' },
  { id: 'i_2', seq: 2, dueDate: day(20), amountSyp: 28620, paidSyp: 0, status: 'UPCOMING' }];
export const contract = { id: 'k_1', reference: 'CTR-2026-000045', orderId: 'o_2', principalSyp: 54000, markupPercent: 6, totalDueSyp: 57240, termDays: 60, status: 'LATE', termsVersion: '1.0', termsText: 'نص تجريبي', signedAt: at, installments, fx: null };
export function liveContract() {
  const s = order('o_2').status;
  const status = s === 'COMPLETED' ? 'ACTIVE' : ['FUNDED', 'DELIVERED'].includes(s) ? 'SIGNED' : 'PENDING_SIGNATURE';
  return { ...contract, status, signedAt: status === 'PENDING_SIGNATURE' ? null : at, installments: status === 'ACTIVE' ? installments : [] };
}
export const investment = { id: 'inv_1', principalSyp: 500000, status: 'ACTIVE', currentRound: 1, roundsCompleted: 0, earnedProfitSyp: 0, depositedAt: at, unlockAt: '2027-12-23T08:00:00Z', createdAt: at, fx: null };
export const allocations = [1, 2, 3, 4].map(n => ({ id: `al_${n}`, dealRef: `CTR-2026-00004${n}`, categoryName: 'شعير', amountSyp: 100000, expectedProfitSyp: 7500, dueDate: day(n * 15), status: 'REPAYING', round: 1 }));
