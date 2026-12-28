import { CreateProductRequest } from '../../api/models/create-product-request';
import { ProductResponse } from '../../api/models/product-response';

/** What the form holds. Numbers are text too, so that "2,5" can be explained instead of disappearing. */
export interface ProductValues {
  name: string;
  description: string;
  category: string;
  price: string;
  currency: string;
  quantityInStock: string;
}

export const LABELS: Record<keyof ProductValues, string> = {
  name: 'Name',
  description: 'Description',
  category: 'Category',
  price: 'Price',
  currency: 'Currency',
  quantityInStock: 'Units on the shelf',
};

export const FIELDS = Object.keys(LABELS) as (keyof ProductValues)[];

export const NEW_PRODUCT: ProductValues = {
  name: '',
  description: '',
  category: '',
  price: '',
  currency: 'USD',
  quantityInStock: '0',
};

export function toValues(product: ProductResponse): ProductValues {
  return {
    name: product.name,
    description: product.description ?? '',
    category: product.category ?? '',
    price: withCents(product.price),
    currency: product.currency,
    quantityInStock: String(product.quantityInStock),
  };
}

export function toRequest(values: ProductValues): CreateProductRequest {
  return {
    name: values.name.trim(),
    description: values.description.trim(),
    // An empty text clears the category. Without one, the server keeps the old category
    category: values.category.trim(),
    price: values.price.trim(),
    currency: values.currency.trim().toUpperCase(),
    quantityInStock: Number(values.quantityInStock),
  };
}

export function isSame(a: ProductValues, b: ProductValues): boolean {
  return FIELDS.every((field) => isEqual(field, a, b));
}

/** A field that the admin and somebody else both changed. */
export interface Clash {
  readonly label: string;
  readonly before: string;
  readonly now: string;
}

/**
 * Moves an edit from the product it started with to the product as it is now. Fields that the admin did not touch
 * take the new values, and the others keep what the admin typed.
 */
export function rebase(
  before: ProductValues,
  mine: ProductValues,
  now: ProductValues,
): { values: ProductValues; clashes: Clash[] } {
  const values = { ...now };
  const clashes: Clash[] = [];
  for (const field of FIELDS) {
    if (!isEqual(field, mine, before) && !isEqual(field, mine, now)) {
      values[field] = mine[field];
      if (!isEqual(field, now, before)) {
        clashes.push({ label: LABELS[field], before: before[field], now: now[field] });
      }
    }
  }
  return { values, clashes };
}

/** "50 " and "50.00" are the same price, and "usd" is USD. */
function isEqual(field: keyof ProductValues, a: ProductValues, b: ProductValues): boolean {
  const [x, y] = [a, b].map((values) => {
    const text = values[field].trim();
    return field === 'price' ? withCents(text) : field === 'currency' ? text.toUpperCase() : text;
  });
  return x === y;
}

/** The server writes the same price as 10, 10.5 or 10.50. */
function withCents(price: string): string {
  const [, whole, cents = ''] = /^(\d+)(?:\.(\d*))?$/.exec(price) ?? [];
  return whole ? `${whole}.${cents.padEnd(2, '0')}` : price;
}
