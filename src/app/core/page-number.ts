/** The page in the address, which can be anything. The first page is 1. */
export function toPageNumber(text: string | undefined): number {
  const number = Number(text);
  return Number.isInteger(number) && number > 0 ? number : 1;
}
