import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { OrderResponse } from '../../api/models/order-response';
import { describeError, hasStatus } from '../../core/errors/describe-error';
import { lastValue } from '../../core/last-value';
import { ConfirmDialog, Question } from '../../shared/confirm-dialog';
import { ErrorMessage } from '../../shared/error-message';
import { StatusLabel } from '../../shared/status-label';
import { FulfillmentOrders } from './fulfillment-orders';
import { orderName } from './order-name';
import { units } from './units';

type Step = 'shipped' | 'delivered';

const COUNTRIES = new Intl.DisplayNames(['en'], { type: 'region' });

/** One order: what to pack, where it goes, and its next step. */
@Component({
  selector: 'app-order-page',
  imports: [
    ErrorMessage,
    MatButtonModule,
    MatCheckboxModule,
    MatProgressBarModule,
    RouterLink,
    StatusLabel,
  ],
  templateUrl: './order-page.html',
  styleUrl: './order-page.scss',
})
export class OrderPage {
  readonly #orders = inject(FulfillmentOrders);
  readonly #dialog = inject(MatDialog);
  readonly #snackBar = inject(MatSnackBar);

  /** From the address. The same page stays when another order is opened. */
  readonly orderId = input.required<string>();

  readonly #revision = signal(0);
  protected readonly loaded = resource({
    params: () => ({ id: this.orderId(), revision: this.#revision() }),
    loader: ({ params }) => this.#orders.get(params.id),
  });
  protected readonly order = lastValue(this.loaded, this.orderId);
  protected readonly error = computed(() => this.loaded.error());
  protected readonly notFound = computed(() => hasStatus(this.error(), 404));
  protected readonly errorText = computed(() => describeError(this.error()));

  /** The positions of the packed products. They start again with another order or status. */
  protected readonly packed = linkedSignal<OrderResponse | undefined, ReadonlySet<number>>({
    source: this.order,
    // The page also loads in the background, which must not undo the work of the packer
    computation: (order, previous) =>
      previous?.source?.id === order?.id && previous?.source?.status === order?.status
        ? (previous?.value ?? new Set())
        : new Set(),
  });
  protected readonly allPacked = computed(() => this.packed().size === this.order()?.items.length);
  readonly #savingId = signal<string | null>(null);
  protected readonly saving = computed(() => this.#savingId() === this.orderId());

  protected readonly orderName = orderName;
  protected readonly units = units;

  #question?: MatDialogRef<ConfirmDialog, boolean>;

  constructor() {
    // The login can end while the question is open
    inject(DestroyRef).onDestroy(() => this.#question?.close(false));
    this.#orders
      .changes(this.orderId)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.#revision.update((revision) => revision + 1));
  }

  protected country(code: string): string {
    return COUNTRIES.of(code) ?? code;
  }

  protected setPacked(position: number, packed: boolean): void {
    const positions = new Set(this.packed());
    if (packed) {
      positions.add(position);
    } else {
      positions.delete(position);
    }
    this.packed.set(positions);
  }

  protected async markAs(step: Step): Promise<void> {
    const id = this.orderId();
    if (!(await this.#confirm(id, step))) {
      return;
    }
    // From here on, another order may be open when an answer arrives
    this.#savingId.set(id);
    try {
      const saved = await (step === 'shipped' ? this.#orders.ship(id) : this.#orders.deliver(id));
      if (this.orderId() === id) {
        this.loaded.set(saved);
      }
      this.#orders.queueChanged();
      this.#snackBar.open(`${orderName(id)} is marked as ${step}.`, undefined, { duration: 5000 });
    } catch (error) {
      this.#explain(id, step, error);
    } finally {
      this.#savingId.update((saving) => (saving === id ? null : saving));
    }
  }

  async #confirm(id: string, step: Step): Promise<boolean> {
    const data: Question = {
      title: `Mark ${orderName(id)} as ${step}?`,
      text: 'The customer is told right away. This cannot be undone.',
      action: `Mark as ${step}`,
    };
    this.#question = this.#dialog.open(ConfirmDialog, { data });
    return (await firstValueFrom(this.#question.afterClosed())) === true;
  }

  #explain(id: string, step: Step, error: unknown): void {
    let text = `${orderName(id)} could not be marked as ${step}. ${describeError(error)}`;
    if (hasStatus(error, 404, 409)) {
      text = `${orderName(id)} was changed by someone else, so it was not marked as ${step}. The page now shows its current state.`;
      this.#orders.queueChanged();
      if (this.orderId() === id) {
        this.loaded.reload();
      }
    }
    this.#snackBar.open(text, 'OK');
  }
}
