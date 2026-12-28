import { computed, inject, Injectable, signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { RxStomp, RxStompState } from '@stomp/rx-stomp';
import { ReconnectionTimeMode } from '@stomp/stompjs';
import {
  distinctUntilChanged,
  filter,
  map,
  merge,
  NEVER,
  Observable,
  of,
  share,
  switchMap,
  tap,
  timer,
} from 'rxjs';

import { ApiConfiguration } from '../../api/api-configuration';
import { Session } from '../auth/session';

export type LiveState = 'connecting' | 'live' | 'offline';

/** How often to load again while there is no connection. */
const POLL_MS = 30_000;

/**
 * Hears from the server when any order is paid, cancelled, shipped or delivered. It is connected for as long as
 * somebody listens to `changes`. The messages are described in contracts/ws/asyncapi-ws.md.
 */
@Injectable({ providedIn: 'root' })
export class LiveOrders {
  readonly #session = inject(Session);
  readonly #url = `${inject(ApiConfiguration).rootUrl.replace(/^http/, 'ws')}/ws/websocket`;
  readonly #state = signal<LiveState>('connecting');

  readonly state = this.#state.asReadonly();

  /**
   * The id of an order that changed, or null when any order may have changed unnoticed. It is only a hint: load the
   * data again to see what is new.
   */
  readonly changes: Observable<string | null> = toObservable(
    computed(() => this.#session.user()?.id),
  ).pipe(
    switchMap((userId) => (userId ? this.#connection() : NEVER)),
    share(),
  );

  #connection(): Observable<string | null> {
    return new Observable((listener) => {
      const stomp = this.#client();
      stomp.activate();
      const hints = merge(this.#unnoticed(stomp), this.#messages(stomp)).subscribe(listener);
      return () => {
        // First, so that the end of this connection is not reported as a lost one
        hints.unsubscribe();
        this.#state.set('connecting');
        void stomp.deactivate();
      };
    });
  }

  #client(): RxStomp {
    const stomp = new RxStomp();
    let refused = false;
    stomp.stompErrors$.subscribe(() => (refused = true));
    stomp.configure({
      brokerURL: this.#url,
      connectionTimeout: 10_000,
      reconnectDelay: 1000,
      reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
      maxReconnectDelay: 30_000,
      // The server sends heartbeats and wants none. A silent connection is dropped without waiting for its goodbye.
      heartbeatIncoming: 10_000,
      heartbeatOutgoing: 0,
      discardWebsocketOnCommFailure: true,
      beforeConnect: async () => {
        if (refused) {
          try {
            await this.#session.renew();
            refused = false;
          } catch {
            // The server cannot be asked now. An error here would end the attempts to connect.
          }
        }
        stomp.stompClient.connectHeaders = {
          Authorization: `Bearer ${this.#session.accessToken()}`,
        };
      },
    });
    return stomp;
  }

  #messages(stomp: RxStomp): Observable<string> {
    return stomp
      .watch('/topic/orders')
      .pipe(map(({ body }) => (JSON.parse(body) as { orderId: string }).orderId));
  }

  /** Emits once after every connect, because nobody listened before it, and regularly without a connection. */
  #unnoticed(stomp: RxStomp): Observable<null> {
    return stomp.connectionState$.pipe(
      filter((state) => state === RxStompState.OPEN || state === RxStompState.CLOSED),
      // Every failed attempt reports CLOSED again, which must not start the 30 seconds anew
      distinctUntilChanged(),
      tap((state) => this.#state.set(state === RxStompState.OPEN ? 'live' : 'offline')),
      switchMap((state) => (state === RxStompState.OPEN ? of(null) : timer(POLL_MS, POLL_MS))),
      map(() => null),
    );
  }
}
