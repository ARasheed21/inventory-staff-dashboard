import { Component, input } from '@angular/core';

/** Draws an icon of `@mdi/js`. Icons only decorate, so screen readers skip them. */
@Component({
  selector: 'app-icon',
  template: `<svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="path()" /></svg>`,
  styles: `
    :host {
      display: inline-block;
      width: 24px;
      height: 24px;
    }
    svg {
      display: block;
      fill: currentColor;
    }
  `,
})
export class Icon {
  readonly path = input.required<string>();
}
