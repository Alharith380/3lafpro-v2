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
    if (value && typeof value === 'object' && 'equals' in value) return row[key] === value.equals;
    return row[key] === value;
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
    let result = this.rows.filter((r) => matches(r, where ?? {}));
    if (orderBy) {
      const [field, direction] = Object.entries(orderBy)[0];
      result = [...result].sort((a, b) => {
        const diff = new Date(a[field]).getTime() - new Date(b[field]).getTime();
        return direction === 'desc' ? -diff : diff;
      });
    }
    return result[0] ?? null;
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

  readonly user = new Delegate(this.users, [['phone'], ['email'], ['nationalId'], ['deviceId']], {
    status: 'PENDING_VERIFICATION',
    kycStatus: 'NOT_SUBMITTED',
  });
  readonly refreshToken = new Delegate(this.refreshTokens, [['tokenHash']], { revokedAt: null });
  readonly otpCode = new Delegate(this.otpCodes, [], { consumedAt: null, attempts: 0 });
  readonly idempotencyRecord = new Delegate(this.idempotencyRecords, [
    ['key', 'userId', 'method', 'path'],
  ]);

  async $connect(): Promise<void> {
    return;
  }

  async $disconnect(): Promise<void> {
    return;
  }
}
