import { expect, Page } from '@playwright/test';

import { change, heading, logIn, nameOf, placeOrder, test } from './support';

async function chooseStatus(page: Page, status: string): Promise<void> {
  await page.getByRole('combobox', { name: 'Status' }).click();
  await page.getByRole('option', { name: status }).click();
  // The list fades out, and a click meanwhile does not open it again
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

test('an admin watches a new order, opens it and sees who changed what', async ({
  page,
  request,
}) => {
  await page.goto('/orders');
  await logIn(page, 'admin');
  await expect(page.getByText('Live', { exact: true })).toBeVisible();

  // The list changes by itself, already before the order is paid
  const lamp = `Lamp ${Date.now()}`;
  const id = await placeOrder(request, [[lamp, 2]]);
  const row = page.getByRole('row', { name: nameOf(id) });
  await expect(row).toContainText('Waiting for payment');
  await expect(row).toContainText('$20.00');
  await change(request, id, 'payment', 'customer');
  await expect(row).toContainText('Paid');

  await row.getByRole('link').click();
  await heading(page, nameOf(id));
  // The demo server takes no real money
  await expect(page.getByText('Nobody started to pay through Paymob.')).toBeVisible();
  const history = page.getByRole('list', { name: 'Changes' }).getByRole('listitem');
  await expect(history).toHaveCount(2);
  await change(request, id, 'ship', 'warehouse');
  await expect(history).toHaveCount(3);
  await expect(history.nth(0)).toContainText('customer');
  await expect(history.nth(0)).toContainText('Placed');
  await expect(history.nth(2)).toContainText('warehouse');
  await expect(history.nth(2)).toContainText('Paid → Shipped');

  await page.getByRole('link', { name: 'Open in the order queue' }).click();
  await expect(page.getByRole('button', { name: 'Mark as delivered' })).toBeVisible();
});

test('an admin filters the orders, and the address keeps the filter', async ({ page, request }) => {
  const id = await placeOrder(request, [['Pen', 1]]);
  await change(request, id, 'cancel', 'customer');
  await page.goto('/orders');
  await logIn(page, 'admin');
  const row = page.getByRole('row', { name: nameOf(id) });
  await expect(row).toBeVisible();

  await chooseStatus(page, 'Delivered');
  await expect(row).toHaveCount(0);
  await chooseStatus(page, 'Cancelled');
  await expect(row).toBeVisible();
  await page.getByLabel('Full username of the customer').fill('nobody');
  await expect(page.getByText('No orders match')).toBeVisible();
  await page.getByLabel('Full username of the customer').fill('customer');
  await expect(row).toBeVisible();
  await expect(page).toHaveURL('/orders?status=cancelled&customer=customer');

  await row.getByRole('link').click();
  await heading(page, nameOf(id));
  await page.reload();
  await page.getByRole('link', { name: 'Back to all orders' }).click();
  await expect(page).toHaveURL('/orders?status=cancelled&customer=customer');
  await expect(row).toBeVisible();
});

test('an admin sees how orders changed the stock of a product', async ({ page, request }) => {
  const stapler = `Stapler ${Date.now()}`;
  const id = await placeOrder(request, [[stapler, 3]]);
  await change(request, id, 'payment', 'customer');
  await page.goto(`/products?search=${encodeURIComponent(stapler)}`);
  await logIn(page, 'admin');
  await page.getByRole('link', { name: stapler }).click();
  await page.getByRole('link', { name: 'History' }).click();
  await heading(page, `History of ${stapler}`);

  const history = page.getByRole('list', { name: 'Changes' }).getByRole('listitem');
  await expect(history).toHaveCount(3);
  await expect(history.nth(0)).toContainText('customer');
  await expect(history.nth(0)).toContainText('Units on the shelf: 10 → 7');
  await expect(history.nth(0)).toContainText('Reserved: 3 → 0');
  await expect(history.nth(1)).toContainText('Reserved: 0 → 3');
  await expect(history.nth(2)).toContainText('admin');
  await expect(history.nth(2)).toContainText('Added');
});
