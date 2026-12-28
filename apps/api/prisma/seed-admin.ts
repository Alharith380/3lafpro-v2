/**
 * Seed حساب المدير (B2، Sprint 1 — التذكرة 1.3).
 * التشغيل: `npm run seed:admin` — يقرأ بيانات الدخول من متغيرات البيئة ولا يكتب سراً في الكود.
 * العملية idempotent: تعيد استخدام الحساب الموجود بنفس الرقم.
 */
import { PrismaClient, UserRole, UserStatus } from '@prisma/client';
import { hash } from 'bcrypt';

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`${name} is required (set it in .env)`);
  }
  return value;
}

async function main(): Promise<void> {
  // بيانات الدخول إلزامية من متغيّرات البيئة — لا قيمة افتراضية في الكود.
  const phone = required('ADMIN_SEED_PHONE');
  const password = required('ADMIN_SEED_PASSWORD');
  const email = required('ADMIN_SEED_EMAIL');
  const fullName = required('ADMIN_SEED_NAME', 'مدير المنصة');
  const alias = required('ADMIN_SEED_ALIAS', 'إدارة #1000');
  const region = required('ADMIN_SEED_REGION', 'ريف دمشق');
  const nationalId = required('ADMIN_SEED_NATIONAL_ID', 'ADMIN00001');
  const deviceId = required('ADMIN_SEED_DEVICE_ID', 'seed-admin-device');

  const prisma = new PrismaClient();

  try {
    const passwordHash = await hash(password, 10);

    const user = await prisma.user.upsert({
      where: { phone },
      update: { status: UserStatus.ACTIVE, role: UserRole.ADMIN },
      create: {
        role: UserRole.ADMIN,
        fullName,
        phone,
        email,
        passwordHash,
        alias,
        region,
        nationalId,
        deviceId,
        status: UserStatus.ACTIVE,
        kycStatus: 'APPROVED',
      },
    });

    console.log(`Admin ready: ${user.alias} (${user.phone}) — status=${user.status}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
