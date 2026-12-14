// src/domain/Slug.ts
import { InvalidSlugError } from './errors';

export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{2,47}$/;

/** Removes Vietnamese diacritics so "Quy trình nấu" becomes "quy-trinh-nau". */
function toAscii(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export const Slug = {
  isValid(value: string): boolean {
    return SLUG_PATTERN.test(value);
  },

  assertValid(value: string): string {
    if (!SLUG_PATTERN.test(value)) {
      throw new InvalidSlugError();
    }
    return value;
  },

  fromTitle(title: string, suffix: string): string {
    const base = toAscii(title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24)
      .replace(/-+$/g, '');
    return `${base || 'diagram'}-${suffix}`;
  }
};
