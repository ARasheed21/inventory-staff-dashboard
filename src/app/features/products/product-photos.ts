import { Component, DestroyRef, inject, input, linkedSignal, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { firstValueFrom } from 'rxjs';

import { ProductImageResponse } from '../../api/models/product-image-response';
import { hasStatus } from '../../core/errors/describe-error';
import { UnsavedChanges } from '../../core/unsaved-changes';
import { ConfirmDialog, Question } from '../../shared/confirm-dialog';
import { Products } from './products';

const MAX_PHOTOS = 5;
const MAX_BYTES = 10 * 1024 * 1024;
const TOO_LARGE = 'This photo is larger than 10 MB. Choose a smaller one.';
const TYPES = ['image/jpeg', 'image/png'];

type Images = readonly ProductImageResponse[];

/** The photos of a product. Every change is saved at once, apart from the form next to it. */
@Component({
  selector: 'app-product-photos',
  imports: [MatButtonModule, MatProgressSpinnerModule],
  templateUrl: './product-photos.html',
  styleUrl: './product-photos.scss',
})
export class ProductPhotos {
  readonly #products = inject(Products);
  readonly #dialog = inject(MatDialog);

  readonly productId = input.required<string>();
  /** The photos when the page was opened. From then on, this component knows better. */
  readonly images = input.required<Images>();

  protected readonly photos = linkedSignal<string, Images>({
    source: this.productId,
    computation: (id, previous) => (previous?.source === id ? previous.value : this.images()),
  });
  protected readonly saving = signal<'photo' | 'order' | null>(null);
  protected readonly message = signal('');
  protected readonly maxPhotos = MAX_PHOTOS;
  protected readonly accepted = TYPES.join();

  #question?: MatDialogRef<ConfirmDialog, boolean>;

  constructor() {
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => this.#question?.close(false));
    inject(UnsavedChanges).watch(destroyRef, () =>
      this.saving() === 'photo'
        ? 'A photo is still being uploaded, and you would not see whether it worked.'
        : null,
    );
  }

  protected address(image: ProductImageResponse): string {
    return this.#products.photoAddress(image.smallUrl);
  }

  protected async add(field: HTMLInputElement): Promise<void> {
    const file = field.files?.[0];
    // Choosing the same file again must count as a change
    field.value = '';
    if (!file || this.saving()) {
      return;
    }
    if (!TYPES.includes(file.type)) {
      this.message.set('Choose a JPEG or PNG file.');
      return;
    }
    if (file.size > MAX_BYTES) {
      this.message.set(TOO_LARGE);
      return;
    }
    await this.#run('photo', async (id) => {
      const added = await this.#products.addPhoto(id, file);
      return [...this.photos(), added];
    });
  }

  /** `step` is -1 towards the cover, or 1 away from it. */
  protected async move(position: number, step: -1 | 1): Promise<void> {
    const target = position + step;
    if (this.saving() || target < 0 || target >= this.photos().length) {
      return;
    }
    const ids = this.photos().map((image) => image.id);
    [ids[position], ids[target]] = [ids[target], ids[position]];
    await this.#run('order', (id) => this.#products.orderPhotos(id, ids));
  }

  protected async remove(image: ProductImageResponse, position: number): Promise<void> {
    if (this.saving()) {
      return;
    }
    const data: Question = {
      title: `Delete photo ${position + 1}?`,
      text: 'Customers no longer see it. This cannot be undone.',
      action: 'Delete',
    };
    this.#question = this.#dialog.open(ConfirmDialog, { data });
    if ((await firstValueFrom(this.#question.afterClosed())) !== true) {
      return;
    }
    await this.#run('order', async (id) => {
      await this.#products.deletePhoto(id, image.id);
      return this.photos().filter((other) => other.id !== image.id);
    });
  }

  /** Shows the photos that `work` answers with. After a refusal, shows what the server has. */
  async #run(kind: 'photo' | 'order', work: (id: string) => Promise<Images>): Promise<void> {
    const id = this.productId();
    this.message.set('');
    this.saving.set(kind);
    try {
      this.photos.set(await work(id));
    } catch (error) {
      if (hasStatus(error, 400)) {
        this.message.set(
          'This photo cannot be read, or it has more than 25 megapixels. Choose another one.',
        );
      } else if (hasStatus(error, 413)) {
        this.message.set(TOO_LARGE);
      } else {
        await this.#catchUp(id, kind, hasStatus(error, 404, 409));
      }
    } finally {
      this.saving.set(null);
    }
  }

  /** Without a clear refusal, the change may have been saved although its answer got lost. */
  async #catchUp(id: string, kind: 'photo' | 'order', refused: boolean): Promise<void> {
    try {
      const { images } = await this.#products.get(id);
      this.photos.set(images);
      if (!refused) {
        this.message.set(
          'Something went wrong. These are the photos as they are now. Try again if your change is missing.',
        );
      } else if (kind === 'order') {
        this.message.set('The photos were changed by someone else. This is how they are now.');
      } else if (images.length >= MAX_PHOTOS) {
        this.message.set(`This product already has ${MAX_PHOTOS} photos.`);
      } else {
        this.message.set('The server is busy with other photos. Please try again in a minute.');
      }
    } catch {
      this.message.set(
        'The server cannot be reached, and your change may have been saved or not. Reload this page before you try again.',
      );
    }
  }
}
