import { Component, inject, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

import { LiveOrders } from '../core/live/live-orders';

/** Puts how the live connection is doing next to the heading inside it. The page itself listens to `LiveOrders`. */
@Component({
  selector: 'app-live-heading',
  imports: [MatButtonModule],
  template: `
    <header>
      <ng-content />
      @if (state() === 'live') {
        <span class="live">Live</span>
      }
    </header>
    <div class="connection">
      <p role="status">
        @if (state() === 'offline') {
          No live connection. {{ name() }} loads every 30 seconds.
        }
      </p>
      @if (state() === 'offline') {
        <button matButton type="button" (click)="refresh.emit()">Refresh</button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    header,
    .connection {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .live {
      display: flex;
      align-items: center;
      gap: var(--spacing-sm);
      font: var(--mat-sys-label-large);
      color: var(--mat-sys-primary);
    }
    .live::before {
      content: '';
      width: var(--spacing-sm);
      height: var(--spacing-sm);
      border-radius: 50%;
      background: currentColor;
    }
    .connection p {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class LiveHeading {
  protected readonly state = inject(LiveOrders).state;

  /** What loads, as the start of a sentence. */
  readonly name = input.required<string>();
  readonly refresh = output();
}
