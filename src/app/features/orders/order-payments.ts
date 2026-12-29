import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';

import { OrderPaymentResponse } from '../../api/models/order-payment-response';
import { PaymentTransactionResponse } from '../../api/models/payment-transaction-response';

const PAID: Record<PaymentTransactionResponse['refundStatus'], string> = {
  NONE: 'Paid for this order',
  DUE: 'Not used for this order. It will be refunded',
  REQUESTED: 'Not used for this order. The refund is requested, but not confirmed yet',
  REFUNDED: 'Refunded',
  STUCK: 'The refund did not work. Refund it in Paymob’s dashboard',
};

const WITHOUT_RESULT: Record<OrderPaymentResponse['status'], string> = {
  STARTED: 'Started, but no money arrived yet',
  SUCCEEDED: 'Money arrived',
  ABANDONED: 'Never finished',
};

interface Line {
  readonly id: string;
  readonly at: string;
  readonly amount: number;
  readonly currency: string;
  readonly text: string;
  /** Paymob's own number, to find the payment there. */
  readonly number?: string;
  readonly needsHelp: boolean;
}

/** What the customer paid, tried to pay and got back. */
@Component({
  selector: 'app-order-payments',
  imports: [CurrencyPipe, DatePipe],
  template: `
    @if (lines().length) {
      <ol aria-label="Payments, oldest first">
        @for (line of lines(); track line.id) {
          <li>
            <p class="when">
              <strong>{{ line.amount | currency: line.currency }}</strong>
              <time [attr.datetime]="line.at">{{ line.at | date: 'MMM d, y, HH:mm' }}</time>
            </p>
            <p [class.problem]="line.needsHelp">{{ line.text }}</p>
            @if (line.number) {
              <p class="number">Paymob transaction {{ line.number }}</p>
            }
          </li>
        }
      </ol>
    } @else {
      <p>Nobody started to pay through Paymob.</p>
    }
  `,
  styles: `
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      padding: var(--spacing-sm) 0;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    li:last-child {
      border-bottom: none;
    }
    p {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .when {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0 var(--spacing-md);
    }
    time,
    .number {
      color: var(--mat-sys-on-surface-variant);
      font-variant-numeric: tabular-nums;
    }
    .problem {
      color: var(--mat-sys-error);
    }
  `,
})
export class OrderPayments {
  readonly payments = input.required<readonly OrderPaymentResponse[]>();

  /** One for each try with a card, and one for a payment that never got that far. */
  protected readonly lines = computed(() =>
    this.payments().flatMap((payment): Line[] =>
      payment.transactions.length
        ? payment.transactions.map((transaction) => ({
            id: transaction.id,
            at: transaction.createdAt,
            amount: transaction.amount,
            currency: transaction.currency,
            text: transaction.succeeded ? PAID[transaction.refundStatus] : 'Declined',
            number: transaction.id,
            needsHelp: transaction.refundStatus === 'STUCK',
          }))
        : [
            {
              id: payment.id,
              at: payment.startedAt,
              amount: payment.amount,
              currency: payment.currency,
              text: WITHOUT_RESULT[payment.status],
              needsHelp: false,
            },
          ],
    ),
  );
}
