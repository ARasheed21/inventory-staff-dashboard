import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  OnInit,
  output,
  resource,
  signal,
} from '@angular/core';
import { form, FormField, FormRoot, required, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { ProductResponse } from '../../api/models/product-response';
import { Session } from '../../core/auth/session';
import { describeError, hasStatus } from '../../core/errors/describe-error';
import { ConfirmDialog, Question } from '../../shared/confirm-dialog';
import {
  Clash,
  isSame,
  LABELS,
  NEW_PRODUCT,
  ProductValues,
  rebase,
  toRequest,
  toValues,
} from './product-values';
import { Products } from './products';

/** The database keeps no longer texts. */
const MAX_LENGTH = 255;
/** The largest number that the server can count to. */
const MAX_UNITS = 2_147_483_647;
const CURRENCIES = new Set(Intl.supportedValuesOf('currency'));

const PRICE = 'Enter a price like 45 or 45.50';
const CURRENCY = 'Enter a currency code like USD';
const UNITS = 'Enter a whole number, 0 or more';

/** The details of a product. A new one opens its own page after saving. */
@Component({
  selector: 'app-product-form',
  imports: [FormField, FormRoot, MatButtonModule, MatFormFieldModule, MatInputModule],
  templateUrl: './product-form.html',
  styleUrl: './product-form.scss',
  host: { '(window:beforeunload)': 'warnBeforeUnload($event)' },
})
export class ProductForm implements OnInit {
  readonly #products = inject(Products);
  readonly #session = inject(Session);
  readonly #router = inject(Router);
  readonly #dialog = inject(MatDialog);
  readonly #snackBar = inject(MatSnackBar);

  /** The product to change. Missing for a new one. */
  readonly product = input<ProductResponse>();
  /** The product as the server has it now, after a save or a refused one. */
  readonly loaded = output<ProductResponse>();

  /** What the edit is based on. A save is only accepted while the server still has this version. */
  readonly #base = signal<ProductResponse | undefined>(undefined);
  readonly #baseValues = computed(() => {
    const base = this.#base();
    return base ? toValues(base) : NEW_PRODUCT;
  });
  readonly #values = signal(NEW_PRODUCT);

  protected readonly productForm = form(
    this.#values,
    (path) => {
      required(path.name, { message: 'Enter a name' });
      required(path.price, { message: PRICE });
      required(path.currency, { message: CURRENCY });
      required(path.quantityInStock, { message: UNITS });
      for (const text of [path.name, path.description, path.category]) {
        validate(text, ({ value }) =>
          value().trim().length > MAX_LENGTH
            ? { kind: 'length', message: `Use at most ${MAX_LENGTH} characters` }
            : null,
        );
      }
      validate(path.name, ({ value }) =>
        value() && !value().trim() ? { kind: 'blank', message: 'Enter a name' } : null,
      );
      validate(path.price, ({ value }) =>
        /^\d{1,12}(\.\d{1,2})?$/.test(value().trim()) ? null : { kind: 'price', message: PRICE },
      );
      validate(path.currency, ({ value }) =>
        CURRENCIES.has(value().trim().toUpperCase())
          ? null
          : { kind: 'currency', message: CURRENCY },
      );
      validate(path.quantityInStock, ({ value }) => this.#checkUnits(value().trim()));
    },
    { submission: { action: () => this.#save() } },
  );

  protected readonly unchanged = computed(() => isSame(this.#values(), this.#baseValues()));
  /** Units that unpaid orders hold. */
  protected readonly reserved = computed(() => {
    const base = this.#base();
    return base ? base.quantityInStock - base.quantityAvailable : 0;
  });
  protected readonly message = signal('');
  protected readonly clashes = signal<readonly Clash[]>([]);

  readonly #loadedCategories = resource({ loader: () => this.#products.categories() });
  /** Only suggestions, so nothing is said when they are missing. */
  protected readonly categories = computed(() =>
    this.#loadedCategories.hasValue() ? this.#loadedCategories.value() : [],
  );
  protected readonly labels = LABELS;

  #question?: MatDialogRef<ConfirmDialog, boolean>;
  #gone = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.#gone = true;
      // The login can end while the question is open
      this.#question?.close(false);
    });
  }

  ngOnInit(): void {
    this.#base.set(this.product());
    this.#values.set(this.#baseValues());
  }

  /** Asks first when something would be lost. */
  async canLeave(): Promise<boolean> {
    // Without a login, the shell leads to the login page, and nothing could be saved anyway
    if (this.unchanged() || this.#session.status() !== 'signed-in') {
      return true;
    }
    const data: Question = {
      title: 'Leave without saving?',
      text: 'Your changes to this product will be lost.',
      action: 'Leave',
    };
    this.#question?.close(false);
    this.#question = this.#dialog.open(ConfirmDialog, { data });
    return (await firstValueFrom(this.#question.afterClosed())) === true;
  }

  protected warnBeforeUnload(event: Event): void {
    if (!this.unchanged()) {
      event.preventDefault();
    }
  }

  /** The server refuses less stock than unpaid orders hold, except when it was already less. */
  #checkUnits(text: string) {
    if (!/^\d+$/.test(text) || Number(text) > MAX_UNITS) {
      return { kind: 'units', message: UNITS };
    }
    const base = this.#base();
    const units = Number(text);
    return base && units < this.reserved() && units < base.quantityInStock
      ? {
          kind: 'reserved',
          message: `Unpaid orders hold ${this.reserved()}, so keep at least that`,
        }
      : null;
  }

  async #save(): Promise<undefined> {
    this.message.set('');
    this.clashes.set([]);
    const base = this.#base();
    const sent = this.#values();
    try {
      const saved = base
        ? await this.#products.change(base.id, { ...toRequest(sent), version: base.version })
        : await this.#products.add(toRequest(sent));
      this.#snackBar.open(`“${saved.name}” is saved.`, undefined, { duration: 5000 });
      if (this.#gone) {
        return;
      }
      this.#moveTo(saved, sent);
      if (!base) {
        // The new product takes the place of the empty form in the history
        await this.#router.navigate(['/products', saved.id], {
          queryParamsHandling: 'preserve',
          replaceUrl: true,
        });
      }
    } catch (error) {
      if (base && hasStatus(error, 409)) {
        await this.#catchUp(base);
      } else {
        this.message.set(
          hasStatus(error, 400)
            ? 'The server did not accept these values. Please check them.'
            : describeError(error),
        );
      }
    }
  }

  /** After a refused save: loads the product again and keeps the edit. */
  async #catchUp(base: ProductResponse): Promise<void> {
    try {
      const now = await this.#products.get(base.id);
      if (this.#gone) {
        return;
      }
      this.clashes.set(this.#moveTo(now, toValues(base)));
      if (now.version === base.version) {
        this.message.set('The server is busy with this product. Please save again.');
      } else if (this.unchanged()) {
        // Also after a save whose answer got lost
        this.message.set('The product already has these values.');
      } else {
        this.message.set(
          'Not saved yet: this product was changed or ordered while you were editing. Your changes are still here. Please check them and save again.',
        );
      }
    } catch (error) {
      this.message.set(`Not saved. ${describeError(error)}`);
    }
  }

  /** Makes `now` the base of the edit. Fields that still are as in `before` take its values. */
  #moveTo(now: ProductResponse, before: ProductValues): readonly Clash[] {
    const { values, clashes } = rebase(before, this.#values(), toValues(now));
    this.#base.set(now);
    this.#values.set(values);
    this.loaded.emit(now);
    return clashes;
  }
}
