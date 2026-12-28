import { Component, effect, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { debounceTime, Subject } from 'rxjs';

/** Somebody who types quickly makes one search, not one for each letter. */
const PAUSE_MS = 300;

/** A search field that tells what to search for after a short pause in typing. */
@Component({
  selector: 'app-search-field',
  imports: [MatFormFieldModule, MatInputModule],
  template: `
    <mat-form-field subscriptSizing="dynamic">
      <mat-label>{{ label() }}</mat-label>
      <input
        matInput
        type="search"
        #field
        [value]="text()"
        (input)="type(field.value)"
        autocomplete="off"
      />
    </mat-form-field>
  `,
  styles: `
    mat-form-field {
      width: 100%;
    }
  `,
})
export class SearchField {
  readonly label = input.required<string>();
  /** What is searched for now, from the address. */
  readonly value = input('');
  readonly searched = output<string>();

  protected readonly text = signal('');
  readonly #typed = new Subject<string>();
  #known = '';

  constructor() {
    // The address answers to what was typed a moment ago. Only a value from elsewhere, like the back button, counts
    effect(() => {
      const value = this.value();
      if (value !== this.#known) {
        this.#known = value;
        this.text.set(value);
      }
    });
    this.#typed.pipe(debounceTime(PAUSE_MS), takeUntilDestroyed()).subscribe((text) => {
      if (text !== this.#known) {
        this.#known = text;
        this.searched.emit(text);
      }
    });
  }

  protected type(text: string): void {
    this.text.set(text);
    this.#typed.next(text.trim());
  }
}
