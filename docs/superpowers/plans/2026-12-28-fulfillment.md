# Fulfillment Implementation Plan (phase 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A warehouse worker opens the order queue, packs an order and marks it as shipped and delivered (stories 47 to 50).

**Architecture:** `QueuePage` shows one page of a list and stays in place while `OrderPage`, its child route, shows one
order. Both load with `resource`. `FulfillmentOrders` talks to the API and tells the queue when an order changed.

**Tech Stack:** Angular 22 (`resource`, `linkedSignal`, child routes), Angular Material (tabs, list, checkbox, dialog,
paginator, snack bar), Vitest, Playwright.

**Spec:** https://claude.ai/artifact/3eeK1xtWw2TnpSr4AbkoBk (approved 28 Dec 2026)

## Global Constraints

- The list, the page and the order are in the address: `/fulfillment/<id>?list=shipped&page=2`. A reload shows the same.
- A new status is shown only after the server confirmed it.
- Shipping needs every product ticked. The ticks are on the screen only and start again with every load of the order.
- Shipping and delivering ask for confirmation, because the backend has no way back.
- Below 1100 px the open order takes the whole width, with a link back to the queue.
- Live updates are phase 3. Until then there is a "Refresh" button.

## Review Focus

- A colleague shipped the order first (409): the page says so and shows the order as it is now.
- The worker opens another order while the answer for the first one is on its way: the second page is not touched.
- An older answer of the queue never replaces a newer one.
- A reload that fails keeps what is on the screen and says that it may be old.
- The login ends while a confirmation is open: the dialog closes and nothing is sent.

### Task 1: API code

- [x] Move `contracts` and the backend version in CI, generate `src/app/api`

### Task 2: Queue

- [x] Tests: lists, order of requests, empty, error, pages, refresh; `QueuePage`

### Task 3: Order

- [x] Tests: products, address, ticks, ship, deliver, 409, 404, no answer, two orders in a row; `OrderPage`

### Task 4: The whole journey

- [x] Playwright against the real backend: a customer pays, a worker ships and delivers, two workers ship the same order

### Task 5: Documentation

- [x] `README.md`, `docs/learning/02-fulfillment.md`
