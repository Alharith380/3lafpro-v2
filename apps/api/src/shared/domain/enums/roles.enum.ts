export enum Role {
  FARMER = 'FARMER',
  TRADER = 'TRADER',
  MILL = 'MILL',
  MILK_TRADER = 'MILK_TRADER',
  INVESTOR = 'INVESTOR',
  ADMIN = 'ADMIN',
}

export const MARKET_MEMBER_ROLES: readonly Role[] = [
  Role.FARMER,
  Role.TRADER,
  Role.MILL,
  Role.MILK_TRADER,
];
