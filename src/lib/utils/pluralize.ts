/*
 * Format a count with the matching singular or plural noun.
 *
 * pluralize(1, 'minute') → '1 minute'
 * pluralize(3, 'try', 'tries') → '3 tries'
 */
const pluralize = (
  count: number,
  singular: string,
  plural = `${singular}s`,
): string => {
  return `${count} ${count === 1 ? singular : plural}`
}

export { pluralize }
