import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { UserProfileResponse } from '../../api/models/user-profile-response';
import { authInterceptor } from './auth.interceptor';
import { CustomerAccountError, Session } from './session';
import { StoredLogin } from './stored-login';
import { TabLock } from './tab-lock';

const API = 'http://localhost:8080/api';
const WORKER: UserProfileResponse = {
  userId: 'w-1',
  username: 'warehouse',
  email: 'warehouse@example.com',
  roles: ['ROLE_WAREHOUSE'],
};
const CUSTOMER: UserProfileResponse = { ...WORKER, userId: 'c-1', roles: ['ROLE_CUSTOMER'] };

function tokens(number: number) {
  return { accessToken: `access-${number}`, refreshToken: `refresh-${number}`, expiresIn: 900 };
}

describe('Session', () => {
  let http: HttpTestingController;
  let stored: StoredLogin;
  let session: Session;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    stored = TestBed.inject(StoredLogin);
    session = TestBed.inject(Session);
  });

  afterEach(() => http.verify());

  /** Waits for the request, because it is sent after a promise. */
  async function request(path: string) {
    return vi.waitFor(() => http.expectOne(`${API}${path}`));
  }

  async function signIn(profile = WORKER): Promise<void> {
    stored.save({ userId: profile.userId, refreshToken: 'refresh-0' });
    const started = session.start();
    (await request('/auth/refresh')).flush(tokens(1));
    (await request('/auth/me')).flush(profile);
    await started;
  }

  function changeInOtherTab(change: () => void): void {
    change();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
  }

  describe('start', () => {
    it('is signed out when nothing is stored', async () => {
      await session.start();

      expect(session.status()).toBe('signed-out');
      expect(session.ended()).toBe(false);
    });

    it('continues the stored login and stores the new refresh token', async () => {
      stored.save({ userId: 'w-1', refreshToken: 'refresh-0' });
      const started = session.start();
      const refresh = await request('/auth/refresh');
      expect(refresh.request.body).toEqual({ refreshToken: 'refresh-0' });
      refresh.flush(tokens(1));
      const me = await request('/auth/me');
      expect(me.request.headers.get('Authorization')).toBe('Bearer access-1');
      me.flush(WORKER);
      await started;

      expect(session.status()).toBe('signed-in');
      expect(session.user()).toEqual({ id: 'w-1', username: 'warehouse', role: 'WAREHOUSE' });
      expect(stored.read()).toEqual({ userId: 'w-1', refreshToken: 'refresh-1' });
    });

    it('says that the login has ended when the server refuses the token', async () => {
      stored.save({ userId: 'w-1', refreshToken: 'refresh-0' });
      const started = session.start();
      (await request('/auth/refresh')).flush(null, { status: 401, statusText: 'Unauthorized' });
      await started;

      expect(session.status()).toBe('signed-out');
      expect(session.ended()).toBe(true);
      expect(stored.read()).toBeNull();
    });

    it('keeps the login while the server cannot be reached, and tries again', async () => {
      stored.save({ userId: 'w-1', refreshToken: 'refresh-0' });
      const started = session.start();
      (await request('/auth/refresh')).error(new ProgressEvent('error'));
      await started;
      expect(session.status()).toBe('unreachable');
      expect(stored.read()?.refreshToken).toBe('refresh-0');

      const again = session.start();
      (await request('/auth/refresh')).flush(tokens(1));
      (await request('/auth/me')).flush(WORKER);
      await again;
      expect(session.status()).toBe('signed-in');
    });

    it('ignores a stored value that it cannot read', async () => {
      localStorage.setItem('inventory-staff.login', '{broken');
      await session.start();

      expect(session.status()).toBe('signed-out');
    });
  });

  describe('login', () => {
    beforeEach(() => session.start());

    it('signs staff in and keeps only the refresh token in the browser', async () => {
      const login = session.login('warehouse', 'secret');
      (await request('/auth/login')).flush(tokens(1));
      (await request('/auth/me')).flush(WORKER);
      await login;

      expect(session.user()?.role).toBe('WAREHOUSE');
      expect(JSON.stringify({ ...localStorage })).toContain('refresh-1');
      expect(JSON.stringify({ ...localStorage })).not.toContain('access-1');
    });

    it('prefers the admin role', async () => {
      const login = session.login('boss', 'secret');
      (await request('/auth/login')).flush(tokens(1));
      (await request('/auth/me')).flush({ ...WORKER, roles: ['ROLE_WAREHOUSE', 'ROLE_ADMIN'] });
      await login;

      expect(session.user()?.role).toBe('ADMIN');
    });

    it('refuses a customer and ends the login on the server', async () => {
      const login = session.login('customer', 'secret');
      const refused = expect(login).rejects.toBeInstanceOf(CustomerAccountError);
      (await request('/auth/login')).flush(tokens(1));
      (await request('/auth/me')).flush(CUSTOMER);
      const logout = await request('/auth/logout');
      expect(logout.request.body).toEqual({ refreshToken: 'refresh-1' });
      logout.flush(null);
      await refused;

      expect(session.status()).toBe('signed-out');
      expect(session.accessToken()).toBeNull();
      expect(stored.read()).toBeNull();
    });

    it('stores nothing when the profile cannot be loaded', async () => {
      const login = session.login('warehouse', 'secret');
      const failed = expect(login).rejects.toBeDefined();
      (await request('/auth/login')).flush(tokens(1));
      (await request('/auth/me')).error(new ProgressEvent('error'));
      (await request('/auth/logout')).error(new ProgressEvent('error'));
      await failed;

      expect(session.accessToken()).toBeNull();
      expect(stored.read()).toBeNull();
    });
  });

  describe('renew', () => {
    it('asks the server once for requests that need it together', async () => {
      await signIn();
      const first = session.renew();
      const second = session.renew();
      (await request('/auth/refresh')).flush(tokens(2));

      expect(await Promise.all([first, second])).toEqual(['access-2', 'access-2']);
    });

    it('waits for other tabs and then uses the token that they stored', async () => {
      let freeLock!: () => void;
      const otherTab = new Promise<void>((resolve) => (freeLock = resolve));
      await signIn();
      vi.spyOn(TestBed.inject(TabLock), 'run').mockImplementation((_, task) => otherTab.then(task));

      const renewal = session.renew();
      stored.save({ userId: 'w-1', refreshToken: 'refresh-from-other-tab' });
      freeLock();
      const refresh = await request('/auth/refresh');
      expect(refresh.request.body).toEqual({ refreshToken: 'refresh-from-other-tab' });
      refresh.flush(tokens(3));

      expect(await renewal).toBe('access-3');
    });

    // Browsers show the writes of another tab with a small delay, also inside the lock
    it.each([
      ['accepted', () => ({ body: tokens(2), status: 200 })],
      ['refused', () => ({ body: null, status: 401 })],
    ])('starts with the newer token when an old one was %s', async (_, answer) => {
      stored.save({ userId: 'w-1', refreshToken: 'refresh-0' });
      const started = session.start();
      const old = await request('/auth/refresh');
      stored.save({ userId: 'w-1', refreshToken: 'refresh-from-other-tab' });
      const { body, status } = answer();
      old.flush(body, { status, statusText: 'Answer' });

      const refresh = await request('/auth/refresh');
      expect(refresh.request.body).toEqual({ refreshToken: 'refresh-from-other-tab' });
      refresh.flush(tokens(3));
      (await request('/auth/me')).flush(WORKER);
      await started;
      expect(session.status()).toBe('signed-in');
      expect(stored.read()?.refreshToken).toBe('refresh-3');
    });

    it('does not bring back a login that was logged out meanwhile', async () => {
      await signIn();
      const renewal = session.renew();
      const refresh = await request('/auth/refresh');
      const logout = session.logout();
      (await request('/auth/logout')).flush(null);
      await logout;
      refresh.flush(tokens(2));

      expect(await renewal).toBeNull();
      expect(stored.read()).toBeNull();
      expect(session.accessToken()).toBeNull();
      expect(session.status()).toBe('signed-out');
    });

    it('ends the session when the server refuses the token', async () => {
      await signIn();
      const renewal = session.renew();
      (await request('/auth/refresh')).flush(null, { status: 401, statusText: 'Unauthorized' });

      expect(await renewal).toBeNull();
      expect(session.status()).toBe('signed-out');
      expect(session.ended()).toBe(true);
    });

    it('keeps the session when the server has a problem', async () => {
      await signIn();
      const renewal = session.renew();
      const failed = expect(renewal).rejects.toBeDefined();
      (await request('/auth/refresh')).flush(null, { status: 503, statusText: 'Unavailable' });
      await failed;

      expect(session.status()).toBe('signed-in');
      expect(stored.read()?.refreshToken).toBe('refresh-1');
    });

    it('never uses the login of someone else', async () => {
      await signIn();
      stored.save({ userId: 'someone-else', refreshToken: 'theirs' });

      expect(await session.renew()).toBeNull();
      expect(session.status()).toBe('signed-out');
      expect(stored.read()?.refreshToken).toBe('theirs');
    });
  });

  describe('logout', () => {
    it('forgets the login at once and tells the server', async () => {
      await signIn();
      const logout = session.logout();

      expect(session.status()).toBe('signed-out');
      expect(session.ended()).toBe(false);
      expect(stored.read()).toBeNull();
      const request1 = await request('/auth/logout');
      expect(request1.request.body).toEqual({ refreshToken: 'refresh-1' });
      request1.flush(null);
      await logout;
    });

    it('also works while the server cannot be reached', async () => {
      await signIn();
      const logout = session.logout();
      (await request('/auth/logout')).error(new ProgressEvent('error'));

      await expect(logout).resolves.toBeUndefined();
    });
  });

  describe('other tabs', () => {
    it('follows a logout', async () => {
      await signIn();
      changeInOtherTab(() => stored.clear());

      expect(session.status()).toBe('signed-out');
    });

    it('follows a login', async () => {
      await session.start();
      changeInOtherTab(() => stored.save({ userId: 'w-1', refreshToken: 'refresh-5' }));
      (await request('/auth/refresh')).flush(tokens(6));
      (await request('/auth/me')).flush(WORKER);

      await vi.waitFor(() => expect(session.status()).toBe('signed-in'));
    });

    it('follows a change to another account', async () => {
      await signIn();
      changeInOtherTab(() => stored.save({ userId: 'a-1', refreshToken: 'refresh-5' }));
      expect(session.user()).toBeNull();
      (await request('/auth/refresh')).flush(tokens(6));
      (await request('/auth/me')).flush({ ...WORKER, userId: 'a-1', roles: ['ROLE_ADMIN'] });

      await vi.waitFor(() => expect(session.user()?.role).toBe('ADMIN'));
    });

    it('does nothing when they only renewed the same login', async () => {
      await signIn();
      changeInOtherTab(() => stored.save({ userId: 'w-1', refreshToken: 'refresh-5' }));

      expect(session.status()).toBe('signed-in');
    });
  });
});
