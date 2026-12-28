# Products and Stock Implementation Plan (phase 4)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An admin finds, adds and edits products and their photos. Warehouse workers and admins see what is on the
shelf, reserved, free and running low (stories 36 to 41).

**Architecture:** `StockPage` loads the whole stock report and searches, sorts and pages it in the browser.
`ProductsPage` asks the server for each page of the catalog. `ProductPage` holds `ProductForm` and `ProductPhotos`, which
save separately. `LowStock` in `core` knows the limit that both features use.

**Tech Stack:** Angular 22 (Signal Forms, `canDeactivate`), Angular Material (table, sort, select, paginator), Vitest,
Playwright.

**Spec:** https://claude.ai/artifact/3eeK1xtWw2TnpSr4AbkoBk (approved 28 Dec 2026)

## Global Constraints

- No backend change: the contract at `abb6f39` has everything.
- Search, category, page and "only low stock" are in the address. The sorting of the stock table is not.
- Low means "at or below the limit". The limit is 10 at first and saved in the browser.
- A save sends the version it is based on. After a 409, fields that the admin did not touch take the new values, and
  the others keep what the admin typed. Nothing is saved again without the admin.
- The backend answers 500 for texts over 255 characters and rounds a third decimal, so the form refuses both.
- Photos are saved at once and are not part of the form. The upload shows no percentage.

## Review Focus

- A sale while the form is open: no typed text is lost, and no old stock number is written back.
- 409 has two reasons: another version, or less stock than unpaid orders hold. Each is explained.
- Leaving with unsaved changes asks first, but never holds up a login that has ended.
- An answer that arrives after the page was left changes nothing on the next page.
- The search field keeps what is typed while the address catches up.

### Task 1: Shared parts

- [x] `LowStock`, `StockLabel`, `SearchField`, `Pages` (the paginator of the queue, now for three lists)

### Task 2: Stock

- [x] Tests: numbers, low and out, limit, search, sorting, pages, empty, error, links by role; `StockPage`

### Task 3: Product list

- [x] Tests: requests, filters, pages, empty, error; `ProductsPage`

### Task 4: Product form

- [x] Tests: add, edit, validation, both kinds of 409, leaving; `ProductForm`, `ProductPage`

### Task 5: Photos

- [x] Tests: add, refuse, order, delete, changed elsewhere; `ProductPhotos`

### Task 6: The whole journey

- [x] Playwright against the real backend: add a product with a photo, edit it while a customer orders it, find it as low

### Task 7: Documentation

- [x] `README.md`, `docs/learning/04-products-and-stock.md`
