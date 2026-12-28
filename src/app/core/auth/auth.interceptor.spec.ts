import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { authInterceptor } from './auth.interceptor';
import { Session } from './session';

const API = 'http://localhost:8080/api';
const EXPIRED = { status: 401, statusText: 'Unauthorized' };

describe('authInterceptor', () => {
  const accessToken = signal<string | null>('old');
  const loginNumber = signal(1);
  const renew = vi.fn<() => Promise<string | null>>();
  let client: HttpClient;
  let http: HttpTestingController;

  beforeEach(() => {
    accessToken.set('old');
    loginNumber.set(1);
    renew.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: Session, useValue: { accessToken, loginNumber, renew } },
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const get = (url: string) => firstValueFrom(client.get(url));

  it('signs requests to the API', async () => {
    const answer = get(`${API}/orders`);
    const request = http.expectOne(`${API}/orders`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer old');
    request.flush('ok');

    expect(await answer).toBe('ok');
  });

  it.each(['https://photos.example.com/1.jpg', `${API}-elsewhere/orders`])(
    'never sends the token to %s',
    async (url) => {
      const answer = get(url);
      const request = http.expectOne(url);
      expect(request.request.headers.has('Authorization')).toBe(false);
      request.flush('ok');
      await answer;
    },
  );

  it.each(['/auth/login', '/auth/refresh', '/auth/logout'])(
    'neither signs nor repeats %s, and does not wait for it forever',
    async (path) => {
      const answer = get(`${API}${path}`);
      const failed = expect(answer).rejects.toMatchObject({ status: 401 });
      const request = http.expectOne(`${API}${path}`);
      expect(request.request.headers.has('Authorization')).toBe(false);
      expect(request.request.timeout).toBeGreaterThan(0);
      request.flush(null, EXPIRED);
      await failed;

      expect(renew).not.toHaveBeenCalled();
    },
  );

  it('renews an expired token and repeats the request once', async () => {
    renew.mockResolvedValue('new');
    const answer = get(`${API}/orders`);
    http.expectOne(`${API}/orders`).flush(null, EXPIRED);
    const repeated = await vi.waitFor(() => http.expectOne(`${API}/orders`));
    expect(repeated.request.headers.get('Authorization')).toBe('Bearer new');
    repeated.flush('ok');

    expect(await answer).toBe('ok');
  });

  it('gives up when the repeated request is refused too', async () => {
    renew.mockResolvedValue('new');
    const failed = expect(get(`${API}/orders`)).rejects.toMatchObject({ status: 401 });
    http.expectOne(`${API}/orders`).flush(null, EXPIRED);
    (await vi.waitFor(() => http.expectOne(`${API}/orders`))).flush(null, EXPIRED);
    await failed;

    expect(renew).toHaveBeenCalledTimes(1);
  });

  it('uses a token that another request has already renewed', async () => {
    const answer = get(`${API}/orders`);
    accessToken.set('new');
    http.expectOne(`${API}/orders`).flush(null, EXPIRED);
    const repeated = await vi.waitFor(() => http.expectOne(`${API}/orders`));
    expect(repeated.request.headers.get('Authorization')).toBe('Bearer new');
    repeated.flush('ok');
    await answer;

    expect(renew).not.toHaveBeenCalled();
  });

  it('does not repeat a request with the token of the next login', async () => {
    const failed = expect(get(`${API}/orders`)).rejects.toMatchObject({ status: 401 });
    accessToken.set('someone else');
    loginNumber.set(2);
    http.expectOne(`${API}/orders`).flush(null, EXPIRED);
    await failed;
  });

  it('does not repeat a request when the login changes during the renewal', async () => {
    renew.mockImplementation(async () => {
      loginNumber.set(2);
      return 'someone else';
    });
    const failed = expect(get(`${API}/orders`)).rejects.toMatchObject({ status: 401 });
    http.expectOne(`${API}/orders`).flush(null, EXPIRED);
    await failed;
  });

  it('passes other errors on', async () => {
    const failed = expect(get(`${API}/orders`)).rejects.toMatchObject({ status: 403 });
    http.expectOne(`${API}/orders`).flush(null, { status: 403, statusText: 'Forbidden' });
    await failed;

    expect(renew).not.toHaveBeenCalled();
  });
});
