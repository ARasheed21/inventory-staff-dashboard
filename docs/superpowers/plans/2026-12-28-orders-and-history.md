# Orders and History Implementation Plan (phase 5)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An admin filters all orders, opens one, and sees who changed an order or a product, from what to what (stories
42 to 46). The app can be built for a real server.

**Architecture:** `OrdersPage` and `OrderDetailsPage` load again when `LiveOrders` reports a change. `History` in
`shared` shows the entries of both histories. `scripts/release.mjs` builds with the address of the real backend.

**Tech Stack:** Angular 22, Angular Material (table, select, paginator), Vitest, Playwright.

**Spec:** https://claude.ai/artifact/3eeK1xtWw2TnpSr4AbkoBk (approved 28 Dec 2026)

## Global Constraints

- Needs the backend with pages for the product history, `previous`, and new and expired orders on `/topic/orders`.
- Status, customer and page are in the address. The server compares the whole username.
- Admins only. The pages change nothing: shipping stays in the order queue, one link away.
- A release talks to its own backend only, and over https.

## Review Focus

- The list never shows orders under the wrong filter, also while it loads or after an error.
- A live message about another order does not load the open one.
- The oldest entry is called "Added" only when it is one.
- A release that still points to localhost must fail to build.

### Task 1: Shared parts

- [x] `LiveHeading`, `DeliveryAddress`, `collectChanges`, `orderName` and `units` from the queue, now for two features
- [x] `History`

### Task 2: All orders

- [x] `OrdersPage`; tests: filters, address, pages, live, offline, empty, error

### Task 3: One order

- [x] `OrderDetailsPage`; tests: items, totals, history, live, not found, only the history fails

### Task 4: Product history

- [x] `ProductHistoryPage`; tests: sale, edit, addition, pages, empty, error

### Task 5: Release build

- [x] `API_URL` as `define`, `scripts/release.mjs`, a step in CI

### Task 6: The whole journey

- [x] Playwright against the real backend, with the development and the release build

### Task 7: Documentation

- [x] `README.md`, `docs/learning/05-orders-and-history.md`
