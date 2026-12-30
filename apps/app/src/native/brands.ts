import type { NativeStatus } from './plugin';

/** Phones that stop background apps unless the user allows them, with their own tips. */
const BRANDS = [
  [/xiaomi|redmi|poco/, 'xiaomi'],
  [/oppo|realme|oneplus/, 'oppo'],
  [/vivo|iqoo/, 'vivo'],
  [/huawei|honor/, 'huawei'],
  [/infinix|tecno|itel/, 'transsion'],
  [/samsung/, 'samsung'],
] as const;

export type Brand = (typeof BRANDS)[number][1];

export const brandOf = ({ manufacturer }: NativeStatus): Brand | undefined =>
  BRANDS.find(([pattern]) => pattern.test(manufacturer))?.[1];
