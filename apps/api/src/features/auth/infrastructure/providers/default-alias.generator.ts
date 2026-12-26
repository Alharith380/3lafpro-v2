import { Injectable } from '@nestjs/common';
import { Role } from '../../../../shared/domain/enums/roles.enum';
import { AliasGeneratorPort } from '../../application/ports/alias-generator.port';

const ROLE_LABEL: Record<Role, string> = {
  [Role.FARMER]: 'فلاح',
  [Role.TRADER]: 'تاجر',
  [Role.MILL]: 'مطحنة',
  [Role.MILK_TRADER]: 'تاجر حليب',
  [Role.INVESTOR]: 'مستثمر',
  [Role.ADMIN]: 'إدارة',
};

@Injectable()
export class DefaultAliasGenerator extends AliasGeneratorPort {
  async generate(role: Role): Promise<string> {
    // Placeholder owned by B1 until B2 delivers the final generateAlias service.
    // Output matches contract shape: "فلاح #1032".
    const n = Math.floor(1000 + Math.random() * 9000);
    return `${ROLE_LABEL[role]} #${n}`;
  }
}
