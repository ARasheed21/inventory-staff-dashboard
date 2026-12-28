import { APIRequestContext, expect, Page, test as base } from '@playwright/test';

export const API = 'http://localhost:8080/api';

/** The Content Security Policy blocks without a visible error, so every journey watches for it. */
export const test = base.extend<{ nothingBlocked: undefined }>({
  nothingBlocked: [
    async ({ context }, use) => {
      const blocked: string[] = [];
      context.on('console', (message) => {
        if (message.text().includes('Content Security Policy')) {
          blocked.push(message.text());
        }
      });
      await use(undefined);
      expect(blocked).toEqual([]);
    },
    { auto: true },
  ],
});

/** For what somebody else does meanwhile, straight at the server. */
export async function tokenOf(request: APIRequestContext, account: string) {
  const answer = await request.post(`${API}/auth/login`, {
    data: { username: account, password: account },
  });
  const { accessToken } = (await answer.json()) as { accessToken: string };
  return { Authorization: `Bearer ${accessToken}` };
}

export async function logIn(page: Page, account: string, password = account): Promise<void> {
  await page.getByLabel('Username').fill(account);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

export const heading = (page: Page, name: string) =>
  expect(page.getByRole('heading', { name })).toBeVisible();
