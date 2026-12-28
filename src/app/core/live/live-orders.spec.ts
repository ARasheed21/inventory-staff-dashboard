import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subscription } from 'rxjs';

import { provideApiConfiguration } from '../../api/api-configuration';
import { Session } from '../auth/session';
import { StaffUser } from '../auth/staff-user';
import { LiveOrders } from './live-orders';

const WORKER: StaffUser = { id: 'w-1', username: 'warehouse', role: 'WAREHOUSE' };
const ADMIN: StaffUser = { id: 'a-1', username: 'admin', role: 'ADMIN' };

/** Plays the server: the test answers the frames that the app sends. */
class FakeSocket {
  static opened: FakeSocket[] = [];

  readyState = 0;
  readonly sent: string[] = [];
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: (event: object) => void;

  constructor(readonly url: string) {
    FakeSocket.opened.push(this);
  }

  send(data: string): void {
    this.sent.push(data);
    const receipt = /^DISCONNECT\n(?:.+\n)*receipt:(.+)\n/.exec(data)?.[1];
    if (receipt) {
      this.receive('RECEIPT', { 'receipt-id': receipt });
    }
  }

  close(): void {
    this.lose();
  }

  open(): void {
    this.readyState = 1;
    this.onopen?.();
  }

  receive(command: string, headers: Record<string, string> = {}, body = ''): void {
    const lines = Object.entries(headers).map(([name, value]) => `${name}:${value}\n`);
    this.onmessage?.({ data: `${command}\n${lines.join('')}\n${body}\0` });
  }

  accept(): void {
    this.open();
    this.receive('CONNECTED', { version: '1.2', 'heart-beat': '4000,0' });
  }

  refuse(): void {
    this.open();
    this.receive('ERROR', { message: 'The access token is invalid or expired' });
    this.lose();
  }

  lose(): void {
    if (this.readyState !== 3) {
      this.readyState = 3;
      this.onclose?.({ code: 1006, wasClean: false });
    }
  }

  tell(orderId: string, status = 'PAID'): void {
    const subscription = /\nid:(.+)\n/.exec(this.frame('SUBSCRIBE')!)![1];
    this.receive(
      'MESSAGE',
      { subscription, 'message-id': '1', destination: '/topic/orders' },
      JSON.stringify({ orderId, status }),
    );
  }

  frame(command: string): string | undefined {
    return this.sent.find((data) => data.startsWith(`${command}\n`));
  }
}

describe('LiveOrders', () => {
  const user = signal<StaffUser | null>(WORKER);
  const accessToken = signal<string | null>('access-1');
  const renew = vi.fn<() => Promise<string | null>>();
  let live: LiveOrders;
  let changes: (string | null)[];
  let listening: Subscription;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', FakeSocket);
    FakeSocket.opened = [];
    user.set(WORKER);
    accessToken.set('access-1');
    renew.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideApiConfiguration('https://shop.example/api'),
        { provide: Session, useValue: { user, accessToken, renew } },
      ],
    });
    live = TestBed.inject(LiveOrders);
    changes = [];
  });

  afterEach(async () => {
    listening?.unsubscribe();
    await pass(0);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const pass = (milliseconds: number) => vi.advanceTimersByTimeAsync(milliseconds);
  const socket = () => FakeSocket.opened.at(-1)!;

  async function settle(): Promise<void> {
    TestBed.tick();
    await pass(0);
  }

  async function listen(): Promise<void> {
    listening = live.changes.subscribe((change) => changes.push(change));
    await settle();
  }

  async function connect(): Promise<void> {
    await listen();
    socket().accept();
    changes = [];
  }

  it('connects with the access token and follows the orders', async () => {
    await listen();
    expect(socket().url).toBe('wss://shop.example/api/ws/websocket');
    expect(live.state()).toBe('connecting');
    socket().accept();

    expect(socket().frame('CONNECT')).toContain('Authorization:Bearer access-1\n');
    expect(socket().frame('SUBSCRIBE')).toContain('destination:/topic/orders\n');
    expect(live.state()).toBe('live');
    // Something may have changed before the subscription
    expect(changes).toEqual([null]);
  });

  it('tells which order changed, and does not poll', async () => {
    await connect();
    socket().tell('order-1');
    socket().tell('order-2', 'SHIPPED');
    expect(changes).toEqual(['order-1', 'order-2']);

    for (let i = 0; i < 12; i++) {
      await pass(10_000);
      socket().onmessage!({ data: '\n' });
    }
    expect(changes).toHaveLength(2);
    expect(live.state()).toBe('live');
  });

  it('asks to load every 30 seconds while it cannot connect', async () => {
    await listen();
    for (let second = 0; second < 95; second++) {
      socket().lose();
      expect(live.state()).toBe('offline');
      await pass(1000);
    }

    expect(changes).toEqual([null, null, null]);
    expect(FakeSocket.opened.length).toBeGreaterThan(4);
    expect(FakeSocket.opened.length).toBeLessThan(12);
  });

  it('connects again after a lost connection and asks to load what was missed', async () => {
    await connect();
    socket().lose();
    expect(live.state()).toBe('offline');
    await pass(1000);
    expect(FakeSocket.opened).toHaveLength(2);
    expect(changes).toEqual([]);
    socket().accept();

    expect(live.state()).toBe('live');
    expect(changes).toEqual([null]);
    socket().tell('order-1');
    expect(changes).toEqual([null, 'order-1']);
  });

  it('notices a connection that went silent', async () => {
    await connect();
    await pass(31_000);

    expect(live.state()).toBe('offline');
  });

  it('gives up on a server that does not answer', async () => {
    await listen();
    await pass(10_000);

    expect(live.state()).toBe('offline');
  });

  it('renews the login when the server refuses the token', async () => {
    renew.mockImplementation(async () => {
      accessToken.set('access-2');
      return 'access-2';
    });
    await listen();
    socket().refuse();
    await pass(1000);

    expect(renew).toHaveBeenCalledTimes(1);
    expect(FakeSocket.opened).toHaveLength(2);
    socket().accept();
    expect(socket().frame('CONNECT')).toContain('Authorization:Bearer access-2\n');
    socket().lose();
    await pass(1000);
    expect(renew).toHaveBeenCalledTimes(1);
  });

  it('keeps trying when the login cannot be renewed right now', async () => {
    renew.mockRejectedValueOnce(new Error('unreachable')).mockResolvedValue('access-2');
    await listen();
    socket().refuse();
    await pass(1000);
    socket().refuse();
    await pass(2000);

    expect(renew).toHaveBeenCalledTimes(2);
    expect(FakeSocket.opened).toHaveLength(3);
  });

  it('shares one connection and closes it with the last listener', async () => {
    await connect();
    const second = live.changes.subscribe();
    await settle();
    expect(FakeSocket.opened).toHaveLength(1);
    listening.unsubscribe();
    expect(socket().readyState).toBe(1);
    second.unsubscribe();
    await pass(0);

    expect(socket().readyState).toBe(3);
    expect(FakeSocket.opened).toHaveLength(1);
    expect(live.state()).toBe('connecting');
    await pass(60_000);
    expect(FakeSocket.opened).toHaveLength(1);
  });

  it('ends with the login and starts again for the next user', async () => {
    await connect();
    const first = socket();
    user.set(null);
    await settle();
    expect(first.readyState).toBe(3);
    await pass(60_000);
    expect(FakeSocket.opened).toHaveLength(1);
    expect(changes).toEqual([]);

    accessToken.set('access-admin');
    user.set(ADMIN);
    await settle();
    socket().accept();
    expect(FakeSocket.opened).toHaveLength(2);
    expect(socket().frame('CONNECT')).toContain('Bearer access-admin\n');
  });
});
