# Phase 4: what products and stock teach about Angular

Each part names the idea, the closest thing in the Flutter app, and the code to read.

## Larger forms (Form, TextFormField)

[`product-form.ts`](../../src/app/features/products/product-form.ts) is one Signal Form over one signal, `#values`.
There is no controller for each field: `[formField]` connects an input to its part of the signal.

- `required` and `validate` are the `validator` of a `TextFormField`. A rule may read any signal. The rule for the units
  reads how many are reserved, so it checks again when that number changes.
- Numbers are kept as text. A number field turns "4,50" into nothing, and then the page can't say what is wrong.
- `submission.action` runs only when every rule is happy. Until then, a submit shows all errors.
- `#save` sends the version that the edit started with. After a 409, `rebase` in
  [`product-values.ts`](../../src/app/features/products/product-values.ts) puts the edit on top of the new product. It
  is a plain function, so nothing of Angular is needed to understand or test it.

## `canDeactivate` (PopScope)

A guard can also stop somebody from leaving. In
[`products.routes.ts`](../../src/app/features/products/products.routes.ts), the router asks
[`UnsavedChanges`](../../src/app/core/unsaved-changes.ts). The form and the photos tell this service what would be lost.
Logging out and closing the browser tab do not go through the router, so the shell and a `beforeunload` listener ask the
same service.

## Tables (DataTable)

[`stock-page.html`](../../src/app/features/stock/stock-page.html) describes columns, not rows: each `matColumnDef` says
what its header and its cells look like, and `columns` in the class says which ones are shown and in what order.

- `matSort` only reports what was clicked. The page keeps that in a signal, and `computed` sorts.
- The stock page gets all products at once, so search, sorting and pages are a chain of `computed`: `matching`, then
  `#sorted`, then `shown`. Only the steps after a change run again.
- The product list gets one page at a time, so there the same inputs are the `params` of a `resource`.

## File upload (image_picker)

- [`product-photos.html`](../../src/app/features/products/product-photos.html) has a hidden `<input type="file">`, and a
  Material button that clicks it.
- The generated `addImage` puts the file into a `FormData`. The browser then writes the content type itself.
- The photos are a `linkedSignal`: they start with the photos of the product and then follow the answers of the server.
  Saving the form does not touch them.

## Your own inputs and outputs

[`search-field.ts`](../../src/app/shared/search-field.ts) has `input()` for what comes in and `output()` for what goes
out, like the parameters and the `onChanged` callback of a widget. Inside, `debounceTime` waits for a pause in typing.

## Try it

1. Sort the stock table by "Free" after a reload too, by keeping the sorting in the address like the search.
2. Open a product in two windows and change the name in one and the price in the other. Save both. Then change the same
   field in both.
3. Remove the `version` in `change` of [`products.ts`](../../src/app/features/products/products.ts). Which test fails, and
   what would happen to a sale?
