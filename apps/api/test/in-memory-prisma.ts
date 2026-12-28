import { Prisma } from '@prisma/client';

type Row = Record<string, any>;

function uniqueError(): Error {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '6.19.3',
  });
}

function matches(row: Row, where: Row): boolean {
  return Object.entries(where).every(([key, value]) => {
    if (key.endsWith('_method_path') && value && typeof value === 'object') {
      return matches(row, value as Row);
    }
    if (key === 'OR' && Array.isArray(value)) {
      return value.some((clause: Row) => matches(row, clause));
    }
    if (key === 'AND' && Array.isArray(value)) {
      return value.every((clause: Row) => matches(row, clause));
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const condition = value as Row;
      if ('equals' in condition) return row[key] === condition.equals;
      if ('contains' in condition) {
        const haystack = String(row[key] ?? '');
        const needle = String(condition.contains ?? '');
        return condition.mode === 'insensitive'
          ? haystack.toLowerCase().includes(needle.toLowerCase())
          : haystack.includes(needle);
      }
      if ('in' in condition) return (condition.in as unknown[]).includes(row[key]);
      if ('startsWith' in condition) {
        return String(row[key] ?? '').startsWith(String(condition.startsWith));
      }
      if ('not' in condition) return row[key] !== condition.not;
      if ('gte' in condition) return compare(row[key], condition.gte) >= 0;
      if ('gt' in condition) return compare(row[key], condition.gt) > 0;
      if ('lte' in condition) return compare(row[key], condition.lte) <= 0;
      if ('lt' in condition) return compare(row[key], condition.lt) < 0;
      return matches(row, condition);
    }
    return row[key] === value;
  });
}

function compare(a: unknown, b: unknown): number {
  const left = a instanceof Date ? a.getTime() : (a as number | string);
  const right = b instanceof Date ? b.getTime() : (b as number | string);
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function sortRows(rows: Row[], orderBy?: Row | Row[]): Row[] {
  if (!orderBy) return rows;
  const clauses = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const clause of clauses) {
      const [field, direction] = Object.entries(clause)[0];
      const diff = compare(a[field], b[field]);
      if (diff !== 0) return direction === 'desc' ? -diff : diff;
    }
    return 0;
  });
}

function applyData(row: Row, data: Row): void {
  for (const [key, value] of Object.entries(data)) {
    if (value && typeof value === 'object' && typeof value.increment === 'number') {
      row[key] = (Number(row[key]) || 0) + value.increment;
    } else {
      row[key] = value;
    }
  }
  row.updatedAt = new Date();
}

class Delegate {
  private static lastTimestamp = 0;

  constructor(
    private readonly rows: Row[],
    private readonly uniqueFields: string[][],
    private readonly defaults: Row = {},
  ) {}

  private nextTimestamp(): Date {
    const ts = Math.max(Date.now(), Delegate.lastTimestamp + 1);
    Delegate.lastTimestamp = ts;
    return new Date(ts);
  }

  async create({ data }: { data: Row }): Promise<Row> {
    const payload = { ...this.defaults, ...data };
    for (const fields of this.uniqueFields) {
      if (this.rows.some((r) => fields.every((f) => r[f] === payload[f]))) {
        throw uniqueError();
      }
    }
    const createdAt = this.nextTimestamp();
    const row = {
      id: `${this.rows.length + 1}`,
      createdAt,
      updatedAt: createdAt,
      ...payload,
    };
    this.rows.push(row);
    return { ...row };
  }

  async findUnique({ where }: { where: Row }): Promise<Row | null> {
    return this.rows.find((r) => matches(r, where)) ?? null;
  }

  async findFirst({ where, orderBy }: { where?: Row; orderBy?: Row }): Promise<Row | null> {
    const result = sortRows(
      this.rows.filter((r) => matches(r, where ?? {})),
      orderBy,
    );
    return result[0] ?? null;
  }

  async findMany(
    { where, orderBy, skip, take }: { where?: Row; orderBy?: Row | Row[]; skip?: number; take?: number } = {},
  ): Promise<Row[]> {
    let result = sortRows(
      this.rows.filter((r) => matches(r, where ?? {})),
      orderBy,
    );
    if (skip) result = result.slice(skip);
    if (take !== undefined) result = result.slice(0, take);
    return result.map((row) => ({ ...row }));
  }

  async count({ where }: { where?: Row } = {}): Promise<number> {
    return this.rows.filter((r) => matches(r, where ?? {})).length;
  }

  async update({ where, data }: { where: Row; data: Row }): Promise<Row> {
    const row = this.rows.find((r) => matches(r, where));
    if (!row) throw new Error('Record not found');
    for (const fields of this.uniqueFields) {
      if (fields.some((f) => f in data)) {
        if (this.rows.some((r) => r !== row && fields.every((f) => r[f] === data[f]))) {
          throw uniqueError();
        }
      }
    }
    applyData(row, data);
    return { ...row };
  }

  async updateMany({ where, data }: { where: Row; data: Row }): Promise<{ count: number }> {
    let count = 0;
    for (const row of this.rows) {
      if (matches(row, where)) {
        applyData(row, data);
        count++;
      }
    }
    return { count };
  }

  async delete({ where }: { where: Row }): Promise<Row> {
    const index = this.rows.findIndex((r) => matches(r, where));
    if (index < 0) throw new Error('Record not found');
    const [row] = this.rows.splice(index, 1);
    return { ...row };
  }
}

export class InMemoryPrisma {
  readonly users: Row[] = [];
  readonly refreshTokens: Row[] = [];
  readonly otpCodes: Row[] = [];
  readonly idempotencyRecords: Row[] = [];
  readonly files: Row[] = [];
  readonly auditLogs: Row[] = [];

  readonly user = new Delegate(this.users, [['phone'], ['email'], ['nationalId'], ['deviceId']], {
    status: 'PENDING_VERIFICATION',
    kycStatus: 'NOT_SUBMITTED',
  });
  readonly refreshToken = new Delegate(this.refreshTokens, [['tokenHash']], { revokedAt: null });
  readonly otpCode = new Delegate(this.otpCodes, [], { consumedAt: null, attempts: 0 });
  readonly idempotencyRecord = new Delegate(this.idempotencyRecords, [
    ['key', 'userId', 'method', 'path'],
  ]);
  readonly file = new Delegate(this.files, [['storageKey']], { status: 'PENDING_UPLOAD' });
  readonly auditLog = new Delegate(this.auditLogs, []);

  async $connect(): Promise<void> {
    return;
  }

  async $disconnect(): Promise<void> {
    return;
  }
}
