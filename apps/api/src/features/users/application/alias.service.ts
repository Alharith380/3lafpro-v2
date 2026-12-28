import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AliasGeneratorPort } from '../../auth/application/ports/alias-generator.port';
import { Role } from '../../../shared/domain/enums/roles.enum';
import { AdminUserRepositoryPort } from './ports/admin-user.repository';

/** تسمية الدور بالعربية كما في العقد: مثال «فلاح #1032». */
export const ROLE_LABELS: Record<Role, string> = {
  [Role.FARMER]: 'فلاح',
  [Role.TRADER]: 'تاجر',
  [Role.MILL]: 'مطحنة',
  [Role.MILK_TRADER]: 'تاجر حليب',
  [Role.INVESTOR]: 'مستثمر',
  [Role.ADMIN]: 'إدارة',
};

/**
 * `generateAlias(role)` — التسليم المتفق عليه لـ B1 (القسم 6).
 * B1 يستدعي المنفذ `AliasGeneratorPort`؛ لربطه بهذه الخدمة يُستورد
 * `UsersApplicationModule` ويُربط `{ provide: AliasGeneratorPort, useExisting: AliasService }`.
 * (خدمة B1 الحالية مؤقتة إلى أن يُنفَّذ هذا الربط.)
 */
@Injectable()
export class AliasService extends AliasGeneratorPort {
  constructor(private readonly users: AdminUserRepositoryPort) {
    super();
  }

  async generate(role: Role): Promise<string> {
    const label = ROLE_LABELS[role] ?? 'مستخدم';

    for (let attempt = 0; attempt < 8; attempt++) {
      const alias = `${label} #${randomInt(1000, 10000)}`;
      const taken = await this.users.findByAlias(alias);
      if (!taken) return alias;
    }

    // احتياطي عند امتلاء الفراغات الأربعة: رقم أطول يقلّل التصادم بشدّة.
    return `${label} #${randomInt(100000, 1000000)}`;
  }
}
