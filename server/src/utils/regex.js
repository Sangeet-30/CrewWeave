/**
 * Safely escapes special regular expression characters to prevent ReDoS and regex injection
 */
export const escapeRegex = (string) => {
  if (typeof string !== 'string') return '';
  return string.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};
