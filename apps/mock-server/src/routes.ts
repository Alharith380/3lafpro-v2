import * as d from './data';
import spec from './spec.json';
type R = { data: (body: any, id: string) => unknown; req?: string[]; money?: boolean; pub?: boolean; list?: boolean; status?: number };
export const routes: [string, R][] = [];
const add = (keys: string, data: any, o: Omit<R, 'data'> = {}) =>
  keys.split(',').forEach(k => routes.push([k.trim(), { data: typeof data === 'function' ? data : () => data, ...o }]));
const list = (keys: string, ...items: any[]) => add(keys, items, { list: true });
const money = { money: true }, pub = { pub: true }, ok = { ok: true }, sent = { sent: true };
// آخر رقم بالهاتف يحدد الدور
const byPhone = ['ADMIN', 'FARMER', 'TRADER', 'MILL', 'MILK_TRADER', 'INVESTOR'];
const tokens = (b: any) => { const role = byPhone[Number(String(b?.phone).slice(-1))] ?? 'FARMER'; return { user: { ...d.user, role }, accessToken: `mock-${role.toLowerCase()}`, refreshToken: 'mock-refresh', expiresIn: 900 }; };

// المنصة والمصادقة
add('GET /health', { status: 'ok', version: 'mock', time: new Date().toISOString() }, pub);
add('GET /config', { currency: 'SYP', minInvestmentUsd: 50, minInvestmentSyp: 6125, creditTermsDays: [30, 60, 90], regions: ['ريف دمشق'], units: ['KG', 'TON', 'BAG', 'LITER'], investmentRounds: 3, principalLockDays: 360, orderCancelMinutes: 60, supportContact: '+963900000009', minAppVersion: { android: '1.0.0', ios: '1.0.0' } }, pub);
add('POST /auth/register', { user: { ...d.user, status: 'PENDING_VERIFICATION', kycStatus: 'NOT_SUBMITTED', membership: null }, otpSent: true }, { pub: true, status: 201, req: ['role', 'fullName', 'phone', 'email', 'password', 'region', 'nationalId', 'deviceId'] });
add('POST /auth/otp/send', { sent: true, resendAfterSeconds: 60 }, { pub: true, req: ['phone', 'purpose'] });
add('POST /auth/otp/verify', (b: any) => b.purpose === 'RESET' ? {} : tokens(b), { pub: true, req: ['phone', 'code', 'purpose'] });
add('POST /auth/login', tokens, { pub: true, req: ['phone', 'password', 'deviceId'] });
add('POST /auth/refresh', { accessToken: 'mock-user', refreshToken: 'mock-refresh', expiresIn: 900 }, { pub: true, req: ['refreshToken'] });
add('POST /auth/forgot-password', sent, pub);
add('POST /auth/reset-password', ok, pub);
add('POST /auth/logout, POST /auth/change-password', ok);
add('GET /auth/me, PATCH /auth/me', d.user);

// الملفات، KYC، العضويات
add('POST /files/upload-url', { fileId: 'f_1', uploadUrl: 'http://localhost:3001/api/v1/mock-upload/f_1', expiresAt: '2030-01-01T00:00:00Z' }, { req: ['purpose', 'mimeType', 'sizeBytes'] });
add('PUT /mock-upload/:id', ok, pub);
add('POST /files/:id/confirm, GET /files/:id', d.file);
add('POST /kyc', { id: 'kyc_1', status: 'PENDING' });
add('GET /kyc/me', { status: 'APPROVED', submittedAt: '2026-12-28T08:00:00Z' });
const kyc = { id: 'kyc_1', userId: 'u_1', role: 'FARMER', status: 'PENDING', submittedAt: '2026-12-28T08:00:00Z' };
list('GET /admin/kyc', kyc);
add('GET /admin/kyc/:id', { ...kyc, user: d.user, files: [d.file] });
add('POST /admin/kyc/:id/approve, POST /admin/membership-closures/:id/approve', { status: 'APPROVED' });
add('POST /admin/kyc/:id/reject, POST /admin/membership-closures/:id/reject', { status: 'REJECTED' });
const plan = { id: 'mp_1', code: 'FARMER_BASIC', role: 'FARMER', name: 'أساسي', annualFeeSyp: 1000, creditLimitSyp: 500000, freeAdsPerMonth: 2, priorityLevel: 1, features: [] };
list('GET /memberships/plans, GET /admin/membership-plans', plan);
add('GET /admin/membership-plans/:id, POST /admin/membership-plans, PATCH /admin/membership-plans/:id', plan);
add('POST /memberships/subscribe, POST /memberships/renew', { membership: d.user.membership }, money);
add('GET /memberships/me', { planCode: 'FARMER_BASIC', creditLimitSyp: 500000, usedCreditSyp: 54000, availableCreditSyp: 446000, expiresAt: d.user.membership.expiresAt, freeAdsLeft: 2 });
add('POST /memberships/close-request', { id: 'mc_1', status: 'PENDING' });
list('GET /admin/membership-closures', { id: 'mc_1', status: 'PENDING' });

// المال (B1)
const payment = { id: 'p_1', purpose: 'WALLET_TOPUP', amountSyp: 50000, status: 'PENDING', createdAt: '2026-12-28T08:00:00Z' };
const checkout = { paymentId: 'p_1', checkoutUrl: 'https://mock.local/pay/p_1' };
add('GET /wallet', { balanceSyp: 150000, heldSyp: 6000, availableSyp: 144000, currency: 'SYP' });
list('GET /wallet/transactions', { id: 'tx_1', type: 'TOPUP', amountSyp: 50000, direction: 'IN', balanceAfterSyp: 150000, ref: { type: 'TOPUP', id: 'tp_1' }, description: 'إيداع', createdAt: payment.createdAt, fx: null });
add('POST /wallet/topups', { ...checkout, status: 'PENDING' }, { money: true, status: 201 });
add('POST /wallet/withdrawals', { id: 'wd_1', status: 'PENDING' }, money);
list('GET /wallet/topups, GET /admin/payments', payment);
list('GET /wallet/withdrawals, GET /admin/withdrawals', { id: 'wd_1', amountSyp: 10000, status: 'PENDING' });
add('POST /admin/withdrawals/:id/approve', { id: 'wd_1', status: 'APPROVED' });
add('POST /admin/withdrawals/:id/mark-paid', { id: 'wd_1', status: 'PAID' }, money);
add('POST /admin/withdrawals/:id/reject', { id: 'wd_1', status: 'REJECTED' });
add('GET /payments/:id', payment);
add('POST /payments/webhook/:provider', ok, pub);
const invoice = { id: 'inv_doc_1', number: 'R-0001', type: 'RECEIPT', amountSyp: 50000, ref: 'p_1', issuedAt: payment.createdAt };
list('GET /invoices', invoice); add('GET /invoices/:id', invoice);
add('POST /investments', { investment: { ...d.investment, status: 'PENDING_CONFIRMATION' }, ...checkout }, { money: true, status: 201 });
list('GET /investments, GET /admin/investments', d.investment);
add('GET /investments/:id', { investment: d.investment, allocations: d.allocations, rounds: [{ round: 1, status: 'ACTIVE', profitSyp: 0, settledAt: null }] });
add('GET /investor/dashboard', { totalInvestedSyp: 500000, activeAllocatedSyp: 400000, idleSyp: 100000, earnedProfitSyp: 0, expectedProfitSyp: 30000, nextDueDate: d.allocations[0].dueDate, nextUnlockAt: d.investment.unlockAt, upcoming: d.allocations.map(a => ({ dealRef: a.dealRef, dueDate: a.dueDate, amountSyp: a.amountSyp })) });
list('GET /investor/statement', { id: 'tx_2', type: 'INVESTMENT', amountSyp: 500000, direction: 'IN', balanceAfterSyp: 500000, ref: { type: 'INVESTMENT', id: 'inv_1' }, description: 'إيداع استثمار', createdAt: d.investment.createdAt, fx: null });
const rate = { sypPerUsd: 122.5, rateType: 'OFFICIAL', source: 'mock', fetchedAt: payment.createdAt, stale: false };
add('GET /fx/rate, POST /admin/fx/refresh, PUT /admin/fx/override', rate); list('GET /admin/fx/rates', rate);

// السوق
const category = { id: 'c_1', name: 'شعير', unit: 'KG', isMilk: false };
const policy = { categoryId: 'c_1', minPriceSyp: 50, maxPriceSyp: 80, updatedAt: payment.createdAt };
list('GET /categories', category); add('POST /admin/categories, PATCH /admin/categories/:id', category);
list('GET /price-policies', policy); add('PUT /admin/price-policies/:categoryId', policy);
list('GET /listings, GET /listings/mine, GET /admin/listings', d.listing);
add('POST /listings', { ...d.listing, status: 'PENDING_APPROVAL' }, { status: 201 });
add('GET /listings/:id, PATCH /listings/:id/status, POST /admin/listings/:id/approve', d.listing);
add('PATCH /listings/:id', { ...d.listing, status: 'PENDING_APPROVAL' });
add('DELETE /listings/:id', ok);
add('POST /listings/:id/promote', { isPromoted: true, promotedUntil: '2027-01-05T00:00:00Z', chargedSyp: 0 }, money);
add('POST /admin/listings/:id/reject', { ...d.listing, status: 'REJECTED' });
add('POST /orders', (b: any) => d.order(b.paymentMode === 'CREDIT' ? 'o_2' : 'o_1', 'PENDING_SELLER'), { money: true, status: 201 });
add('GET /orders, GET /admin/orders', () => [d.order('o_1'), d.order('o_2')], { list: true });
add('GET /orders/:id', (_: any, id: string) => d.order(id));
const to = (status: string) => (_: any, id: string) => d.order(id, status);
add('POST /orders/:id/accept', to('AWAITING_PAYMENT'));
add('POST /orders/:id/reject', to('REJECTED'));
add('POST /orders/:id/deliver', to('DELIVERED'));
add('POST /orders/:id/pay', (_: any, id: string) => d.order(id, id === 'o_2' ? 'AWAITING_CONTRACT' : 'FUNDED'), money);
add('POST /orders/:id/confirm-delivery', to('COMPLETED'), money);
add('POST /orders/:id/cancel', (b: any, id: string) => b.confirm === true ? d.order(id, 'CANCELLED') : { allowed: true, refundSyp: 6000, forfeitSyp: 0, reason: null }, money);
add('GET /admin/orders/:id/parties', { buyer: d.user, seller: { ...d.user, id: 'u_2', role: 'TRADER' } });

// الدين
add('GET /credit/limit', { limitSyp: 500000, usedSyp: 54000, availableSyp: 446000, standing: 'GOOD' });
add('POST /credit/quote', { cashTotalSyp: 60000, depositSyp: 6000, financedSyp: 54000, markupPercent: 6, markupSyp: 3240, totalDueSyp: 57240, installmentsCount: 2, schedulePreview: d.installments.map(({ seq, dueDate, amountSyp }) => ({ seq, dueDate, amountSyp })) });
add('POST /contracts', { ...d.contract, status: 'PENDING_SIGNATURE', signedAt: null }, { money: true, status: 201 });
add('GET /contracts, GET /admin/contracts', () => [d.liveContract()], { list: true });
add('GET /contracts/:id', () => d.liveContract());
add('GET /admin/contracts/:id', { ...d.contract, legalCase: null });
add('POST /contracts/:id/sign-otp', sent);
add('POST /contracts/:id/sign', { ...d.contract, status: 'SIGNED' }, money);
add('GET /contracts/:id/installments', d.installments);
add('POST /installments/:id/pay', { installment: { ...d.installments[0], paidSyp: 28620, status: 'PAID' }, contract: d.contract }, money);
add('POST /contracts/:id/settle', { ...d.contract, status: 'COMPLETED' }, money);
add('POST /admin/contracts/:id/mark-default', { ...d.contract, status: 'DEFAULTED' }, money);
add('PATCH /admin/contracts/:id/legal-case', { status: 'OPEN', notes: '', recoveredSyp: 0 });

// الحوكمة والإشعارات
const dispute = { id: 'ds_1', orderId: 'o_1', type: 'WEIGHT', status: 'OPEN', description: 'نقص وزن', createdAt: payment.createdAt };
const message = { id: 'm_1', author: 'ME', text: 'رسالة', fileIds: [], createdAt: payment.createdAt };
add('POST /disputes', dispute, { status: 201 }); list('GET /disputes, GET /admin/disputes', dispute);
add('GET /disputes/:id, GET /admin/disputes/:id', { dispute, messages: [message] });
add('POST /disputes/:id/messages', message); add('POST /admin/disputes/:id/messages', { ...message, author: 'ADMIN' });
add('POST /admin/disputes/:id/resolve', { ...dispute, status: 'RESOLVED' }, money);
const penalty = { id: 'pn_1', level: 'WARNING', reason: 'LATE_PAYMENT', createdAt: payment.createdAt };
add('GET /penalties/me', { standing: 'WARNED', active: [penalty], creditLimitAfterPenaltySyp: 500000 });
list('GET /admin/penalties', penalty); add('POST /admin/penalties, POST /admin/penalties/:id/revoke', penalty);
const note = { id: 'n_1', type: 'ORDER', title: 'طلب', message: 'تحدّث طلبك', isRead: false, data: { entity: 'ORDER', id: 'o_1' }, createdAt: payment.createdAt };
list('GET /notifications', note); add('PATCH /notifications/:id/read', { ...note, isRead: true });
add('POST /notifications/read-all', { updated: 1 });
add('GET /notifications/preferences, PUT /notifications/preferences', { push: true, types: { ORDER: true } });
add('POST /devices, DELETE /devices/:pushToken', ok);
add('POST /admin/notifications/broadcast', { queued: 1 });

// الإدارة
list('GET /admin/users', d.user);
add('GET /admin/users/:id', { ...d.user, credit: { usedSyp: 54000 }, penalties: [penalty], orders: [] });
add('PATCH /admin/users/:id/status', (b: any) => ({ ...d.user, status: b.status }), { req: ['status', 'reason'] });
list('GET /admin/audit-logs', { id: 'a_1', actorId: 'u_admin', action: 'USER_VIEW', entityType: 'USER', entityId: 'u_1', createdAt: payment.createdAt });
add('GET /admin/treasury, POST /admin/treasury/adjustments', { totalFundsSyp: 1000000, allocatedSyp: 400000, availableSyp: 600000, reserveSyp: 0, reserveTargetSyp: null, utilizationPercent: 40, investorsCount: 1, exposureByStatus: {} });
routes[routes.length - 1][1].money = true; // adjustments
list('GET /admin/ledger/entries');
add('GET /admin/ledger/integrity', { balanced: true, debitsSyp: 0, creditsSyp: 0, mismatches: [], checkedAt: payment.createdAt });
add('GET /admin/settings, PUT /admin/settings', spec.settings);
add('GET /admin/reports/summary', { usersByRole: { FARMER: 1 }, activeListings: 1, ordersCount: 1, gmvSyp: 60000, completedOrders: 0, openDisputes: 1, pendingKyc: 1 });
list('GET /admin/reports/marketplace');
add('GET /admin/reports/portfolio', { financedSyp: 54000, repaidSyp: 0, outstandingSyp: 57240, overdueSyp: 28620, defaultRatePercent: 0, aging: { '0-30': 28620, '31-60': 0, '61-90': 0, '90+': 0 } });
add('GET /admin/reports/revenue', { bySource: { SUBSCRIPTION: 0, FINANCE_MARGIN: 0, COMMISSION: 0, ADS: 0, SERVICES: 0 }, totalSyp: 0 });
