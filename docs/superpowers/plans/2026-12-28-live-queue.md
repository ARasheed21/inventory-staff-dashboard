# Live Queue Implementation Plan (phase 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A paid order appears in the queue without a refresh (story 51).

**Architecture:** `LiveOrders` in `core/live` holds one STOMP connection for as long as a page listens to it. It says
which order changed and how the connection is doing. The pages load again; they never use the message as data.

**Tech Stack:** `@stomp/rx-stomp` over a plain WebSocket (`/api/ws/websocket`), RxJS, `toObservable`,
`takeUntilDestroyed`, Vitest, Playwright.

**Spec:** https://claude.ai/artifact/3eeK1xtWw2TnpSr4AbkoBk (approved 28 Dec 2026)

## Global Constraints

- A message is a hint to load again and never changes a status by itself.
- Without a connection, the page says so, loads every 30 seconds and keeps trying to connect.
- "Refresh" is there only while there is no live connection.
- Only `Session` renews tokens. A connection that the server refused gets a renewed token.

## Review Focus

- Changes between the first load, or a lost connection, and the subscription are not missed: every connect loads again.
- Failed attempts to connect do not push the 30 seconds further away.
- Loading in the background keeps the ticks of the open order, until its status changes.
- The connection ends with the page and with the login, and never continues for another user.
- Many messages at once make few requests.

### Task 1: Connection

- [x] Tests against a fake socket: connect, message, lost, polling, reconnect, refused token, logout, last listener
- [x] `LiveOrders`

### Task 2: Pages

- [x] Tests: the queue loads again, several messages load once, offline notice, open order, ticks
- [x] `QueuePage`, `OrderPage`

### Task 3: The whole journey

- [x] Playwright against the real backend: a paid order arrives, a connection is lost and comes back

### Task 4: Documentation

- [x] `README.md`, `docs/learning/03-live-queue.md`
