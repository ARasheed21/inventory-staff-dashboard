import { Component, computed, input } from '@angular/core';

import { ShippingAddress } from '../api/models/shipping-address';

const COUNTRIES = new Intl.DisplayNames(['en'], { type: 'region' });

/** Where an order goes. */
@Component({
  selector: 'app-delivery-address',
  template: `
    <address>
      <span>{{ address().street }}</span>
      <span>{{ address().postalCode }} {{ address().city }}</span>
      @if (address().state) {
        <span>{{ address().state }}</span>
      }
      <span>{{ country() }}</span>
    </address>
  `,
  styles: `
    address {
      font-style: normal;
    }
    span {
      display: block;
      overflow-wrap: anywhere;
    }
  `,
})
export class DeliveryAddress {
  readonly address = input.required<ShippingAddress>();
  protected readonly country = computed(() => {
    const code = this.address().country;
    return COUNTRIES.of(code) ?? code;
  });
}
