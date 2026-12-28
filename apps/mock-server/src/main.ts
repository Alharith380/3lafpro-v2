import 'reflect-metadata';
import { All, Controller, Module, Req, Res } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Request, Response } from 'express';
import { routes } from './routes';
import spec from './spec.json';

const statusOf = (code: string): number => (spec.errors as Record<string, number>)[code] ?? 0;
type Rule = { roles: string[] | null; required: string[] };
const samples: Record<string, object> = {
  VALIDATION_ERROR: { fields: ['phone'] }, ACCOUNT_NOT_ACTIVE: { status: 'PENDING_VERIFICATION' }, PRICE_OUT_OF_RANGE: { minSyp: 50, maxSyp: 80 },
  INSUFFICIENT_STOCK: { availableQuantity: 18000 }, CREDIT_LIMIT_EXCEEDED: { availableSyp: 120000 }, MIN_INVESTMENT: { minSyp: 6125 },
  WITHDRAWAL_LOCKED: { unlockAt: '2027-12-23T08:00:00Z' } };
const enums: Record<string, string> = { paymentMode: 'CASH CREDIT', deliveryMethod: 'PICKUP SELLER_DELIVERY', unit: 'KG TON BAG LITER', platform: 'android ios' };
function query(items: any[], q: any) {
  let out = items.filter(i => Object.entries(q).every(([k, v]) => {
    if (k === 'q') return `${i.title ?? i.fullName ?? ''} ${i.description ?? ''}`.includes(String(v));
    if (k === 'minPriceSyp') return i.unitPriceSyp >= Number(v);
    if (k === 'maxPriceSyp') return i.unitPriceSyp <= Number(v);
    if (k === 'sellerRole') return i.seller?.role === v;
    if (k === 'paymentMode' && i.paymentOptions) return v === 'CREDIT' ? i.paymentOptions.credit.enabled : i.paymentOptions.cash;
    if (k === 'as') return i.myRole === String(v).toUpperCase();
    return !(k in i) || String(i[k]) === v;
  }));
  const [by, dir] = String(q.sort ?? '').split(':');
  const field = ({ price: 'unitPriceSyp', date: 'createdAt', promoted: 'isPromoted' } as Record<string, string>)[by] ?? by;
  if (field) out = [...out].sort((a, b) => (a[field] > b[field] ? 1 : a[field] < b[field] ? -1 : 0) * (dir === 'desc' || by === 'promoted' || by === 'date' ? -1 : 1));
  return out;
}
const ROLES = ['FARMER', 'TRADER', 'MILL', 'MILK_TRADER', 'INVESTOR', 'ADMIN'];
const table = routes.map(([key, route]) => {
  const [method, path] = key.split(' ');
  return { method, re: new RegExp(`^/api/v1${path.replace(/:\w+/g, '([^/]+)')}/?$`), route, rule: (spec.routes as Record<string, Rule>)[key] };
});
const replay = new Map<string, { req: string; status: number; body: unknown }>();

@Controller()
class MockController {
  @All('*')
  handle(@Req() req: Request, @Res() res: Response) {
    const fail = (code: string, details?: object) => {
      if (code === 'RATE_LIMITED') res.setHeader('Retry-After', '30');
      return res.status(statusOf(code)).json({ success: false, error: { code, message: (spec.messages as Record<string, string>)[code], ...((details ?? samples[code]) && { details: details ?? samples[code] }) } });
    };
    const forced = String(req.headers['mock-error'] ?? '');
    if (statusOf(forced)) return fail(forced);
    const hit = table.find(t => t.method === req.method && t.re.test(req.path));
    if (!hit) return fail('NOT_FOUND');
    const { route, rule } = hit, body = req.body ?? {};
    const token = req.headers.authorization?.replace('Bearer ', '');
    const role = ROLES.find(r => token === `mock-${r.toLowerCase()}`);
    if (rule?.roles && !role) return fail('UNAUTHORIZED');
    if (rule?.roles && !rule.roles.includes(role!)) return fail(req.path.endsWith('/listings') && role === 'MILK_TRADER' ? 'MILK_RULE_VIOLATION' : 'FORBIDDEN');
    const fields = (rule?.required ?? []).filter(f => body[f] === undefined || body[f] === '');
    if (fields.length) return fail('VALIDATION_ERROR', { fields });
    if (req.path.endsWith('/orders') && req.method === 'POST' && body.paymentMode === 'CREDIT' && role !== 'FARMER') return fail('CREDIT_NOT_ALLOWED');
    if (body.code !== undefined && req.path.includes('/auth/') && body.code !== '123456') return fail('OTP_INVALID');
    if (req.path.endsWith('/sign') && body.otpCode !== '123456') return fail('OTP_INVALID');
    const badEnum = Object.keys(enums).filter(k => body[k] !== undefined && !enums[k].split(' ').includes(body[k]));
    if (badEnum.length) return fail('VALIDATION_ERROR', { fields: badEnum });
    // l_2 عرض حليب تجريبي
    if (req.method === 'POST' && req.path.endsWith('/orders')) {
      const milk = body.listingId === 'l_2';
      if ((milk && role === 'FARMER') || (!milk && role === 'MILK_TRADER')) return fail('MILK_RULE_VIOLATION');
    }
    // في الـ mock: الفلاح هو المشتري والتاجر هو البائع
    const action = req.path.match(/\/orders\/[^/]+\/(accept|reject|deliver|pay|confirm-delivery)$/)?.[1];
    if (action && !req.path.includes('/admin/') && role !== (['accept', 'reject', 'deliver'].includes(action) ? 'TRADER' : 'FARMER')) return fail('NOT_FOUND');
    const key = route.money ? req.headers['idempotency-key'] : undefined;
    if (route.money && !key) return fail('VALIDATION_ERROR', { fields: ['Idempotency-Key'] });
    const cacheKey = `${token}:${key}`, signature = `${req.method} ${req.path} ${JSON.stringify(body)}`;
    const old = key ? replay.get(cacheKey) : undefined;
    if (old) return old.req === signature ? res.status(old.status).json(old.body) : fail('IDEMPOTENCY_CONFLICT');
    let data = route.data(body, hit.re.exec(req.path)![1]) as any;
    if (route.list) data = query(data, req.query);
    if (req.query.format === 'csv' && /\/(statement|revenue)$/.test(req.path)) {
      const rows: any[] = Array.isArray(data) ? data : Object.entries(data.bySource).map(([source, amountSyp]) => ({ source, amountSyp }));
      const cell = (v: unknown) => `"${String(typeof v === 'object' ? JSON.stringify(v) : v).replace(/"/g, '""')}"`;
      return res.type('text/csv').send([Object.keys(rows[0] ?? {}).join(','), ...rows.map(r => Object.values(r).map(cell).join(','))].join('\n'));
    }
    const page = Number(req.query.page) || 1, limit = Math.min(Number(req.query.limit) || 20, 100);
    const out = route.list
      ? { success: true, data: data.slice((page - 1) * limit, page * limit), meta: { page, limit, total: data.length, totalPages: Math.ceil(data.length / limit), ...(req.path.endsWith('/notifications') && { unreadCount: 1 }) } }
      : { success: true, data };
    const status = route.status ?? 200;
    if (key) replay.set(cacheKey, { req: signature, status, body: out });
    return res.status(status).json(out);
  }
}
@Module({ controllers: [MockController] })
class AppModule {}

async function main() {
  const app = await NestFactory.create(AppModule, { logger: ['error'] });
  app.enableCors();
  app.setGlobalPrefix('api/v1');
  await app.listen(process.env.PORT ?? 3001);
}
main();
