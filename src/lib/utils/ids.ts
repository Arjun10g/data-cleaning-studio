import { customAlphabet } from 'nanoid';

/**
 * Letters-and-digits only so generated ids are safe to embed in SQL
 * identifiers without escaping. Used for every new Dataset.
 */
export const safeId = customAlphabet(
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
  10,
);
