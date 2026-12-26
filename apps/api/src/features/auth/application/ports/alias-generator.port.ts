import { Role } from '../../../../shared/domain/enums/roles.enum';

export abstract class AliasGeneratorPort {
  abstract generate(role: Role): Promise<string>;
}
