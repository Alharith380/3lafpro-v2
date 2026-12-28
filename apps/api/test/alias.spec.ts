import { AliasService, ROLE_LABELS } from '../src/features/users/application/alias.service';
import { AdminUserRepositoryPort } from '../src/features/users/application/ports/admin-user.repository';
import { Role } from '../src/shared/domain/enums/roles.enum';

function stubRepo(options: { collideFirst?: number } = {}) {
  let calls = 0;
  const taken = new Set<string>();

  const repo = {
    findByAlias: async (alias: string) => {
      calls += 1;
      if (options.collideFirst && calls <= options.collideFirst) {
        return { id: `dup_${calls}` } as never;
      }
      if (taken.has(alias)) return { id: 'dup' } as never;
      return null;
    },
  } as unknown as AdminUserRepositoryPort;

  return { repo, calls: () => calls, taken };
}

describe('Sprint 1.3 generateAlias(role)', () => {
  it('produces the contract shape for every role', async () => {
    const { repo } = stubRepo();
    const service = new AliasService(repo);

    for (const [role, label] of Object.entries(ROLE_LABELS)) {
      const alias = await service.generate(role as Role);
      expect(alias).toMatch(new RegExp(`^${label} #\\d{4}$`));
    }
  });

  it('retries when the generated alias is already taken', async () => {
    const { repo, calls } = stubRepo({ collideFirst: 3 });
    const service = new AliasService(repo);

    const alias = await service.generate(Role.FARMER);

    expect(calls()).toBe(4);
    expect(alias).toMatch(/^فلاح #\d{4}$/);
  });

  it('never repeats an alias across many generations', async () => {
    const { repo, taken } = stubRepo();
    const service = new AliasService(repo);

    const results: string[] = [];
    for (let i = 0; i < 60; i++) {
      const alias = await service.generate(Role.TRADER);
      expect(taken.has(alias)).toBe(false);
      taken.add(alias);
      results.push(alias);
    }

    expect(new Set(results).size).toBe(60);
    for (const alias of results) {
      expect(alias).toMatch(/^تاجر #\d{4}$/);
    }
  });
});
