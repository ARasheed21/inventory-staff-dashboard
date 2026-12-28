import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

/** Says what went wrong and offers to try again. */
@Component({
  selector: 'app-error-message',
  imports: [MatButtonModule],
  template: `
    <p role="alert">{{ text() }}</p>
    <button matButton="outlined" type="button" (click)="retry.emit()">Try again</button>
  `,
  styles: `
    :host {
      display: block;
      padding: var(--spacing-md) 0;
    }
    p {
      margin: 0 0 var(--spacing-sm);
      color: var(--mat-sys-error);
    }
  `,
})
export class ErrorMessage {
  readonly text = input.required<string>();
  readonly retry = output();
}
