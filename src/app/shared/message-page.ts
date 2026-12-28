import { Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';

/** A page that only says something. Its texts come from the data of the route. */
@Component({
  selector: 'app-message-page',
  imports: [MatButtonModule, RouterLink],
  template: `
    <h1>{{ heading() }}</h1>
    <p>{{ text() }}</p>
    @if (homeLink()) {
      <a matButton="filled" routerLink="/">Go to the start page</a>
    }
  `,
})
export class MessagePage {
  readonly heading = input.required<string>();
  readonly text = input.required<string>();
  readonly homeLink = input(false);
}
