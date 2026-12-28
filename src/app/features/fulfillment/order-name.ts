/** Ids are long. The first part is enough to tell the orders in a warehouse apart. */
export function orderName(id: string): string {
  return `Order ${id.slice(0, 8)}`;
}
