import {
  mdiClipboardListOutline,
  mdiPackageVariantClosed,
  mdiTagOutline,
  mdiWarehouse,
} from '@mdi/js';

import { StaffRole } from '../auth/staff-user';

export interface MenuItem {
  readonly path: string;
  readonly label: string;
  readonly icon: string;
  readonly roles: readonly StaffRole[];
}

/** The menu and the route guards both use this list, so they cannot disagree. */
export const MENU = {
  fulfillment: {
    path: 'fulfillment',
    label: 'Order queue',
    icon: mdiPackageVariantClosed,
    roles: ['WAREHOUSE', 'ADMIN'],
  },
  stock: { path: 'stock', label: 'Stock', icon: mdiWarehouse, roles: ['WAREHOUSE', 'ADMIN'] },
  products: { path: 'products', label: 'Products', icon: mdiTagOutline, roles: ['ADMIN'] },
  orders: { path: 'orders', label: 'All orders', icon: mdiClipboardListOutline, roles: ['ADMIN'] },
} as const satisfies Record<string, MenuItem>;

export function menuFor(role: StaffRole): readonly MenuItem[] {
  const items: readonly MenuItem[] = Object.values(MENU);
  return items.filter((item) => item.roles.includes(role));
}
