/** With the thousands always apart, as the design writes them */
export function formatAmount(value: number, language: string): string {
  return new Intl.NumberFormat(language, {
    useGrouping: 'always',
  } as unknown as Intl.NumberFormatOptions).format(value);
}
