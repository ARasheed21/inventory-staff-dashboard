import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';

import { AuditEntryResponse } from '../api/models/audit-entry-response';

export type Snapshot = AuditEntryResponse['snapshot'];

/** One thing that can change, and how to show its value. */
export interface HistoryField {
  readonly label: string;
  readonly text: (snapshot: Snapshot) => string;
}

/** Who changed something, when, and from what to what. */
@Component({
  selector: 'app-history',
  imports: [DatePipe],
  template: `
    <ol [attr.aria-label]="label()">
      @for (entry of shown(); track entry.revision) {
        <li>
          <p class="when">
            <strong>{{ entry.author }}</strong>
            <time [attr.datetime]="entry.timestamp | date: 'yyyy-MM-ddTHH:mm:ssZZZZZ'">{{
              entry.timestamp | date: 'MMM d, y, HH:mm:ss'
            }}</time>
          </p>
          @if (entry.title) {
            <p>{{ entry.title }}</p>
          }
          @for (change of entry.changes; track change.label) {
            <p class="change">
              {{ change.label }}:
              @if (change.before !== null) {
                {{ change.before || 'nothing' }} →
              }
              <strong>{{ change.now || 'nothing' }}</strong>
            </p>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      padding: var(--spacing-sm) 0;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    li:last-child {
      border-bottom: none;
    }
    p {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .when {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0 var(--spacing-md);
    }
    time {
      color: var(--mat-sys-on-surface-variant);
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class History {
  readonly label = input.required<string>();
  readonly entries = input.required<readonly AuditEntryResponse[]>();
  readonly fields = input.required<readonly HistoryField[]>();
  /** What to call the first entry, for example "Placed". */
  readonly added = input.required<string>();

  protected readonly shown = computed(() =>
    this.entries().map((entry) => {
      const changes = this.#changes(entry);
      return {
        revision: entry.revision,
        timestamp: entry.timestamp,
        author: nameOf(entry.author),
        title: this.#title(entry, changes.length),
        changes,
      };
    }),
  );

  /** Everything that has a value for the first entry, and what is different for the others. */
  #changes({ revisionType, snapshot, previous }: AuditEntryResponse) {
    if (revisionType === 'DEL') {
      return [];
    }
    return this.fields()
      .map(({ label, text }) => ({
        label,
        before: previous ? text(previous) : null,
        now: text(snapshot),
      }))
      .filter(({ before, now }) => (before === null ? now : before !== now));
  }

  #title({ revisionType, previous }: AuditEntryResponse, changes: number): string | null {
    if (revisionType === 'DEL') {
      return 'Deleted';
    }
    if (!previous) {
      // Whatever is older than the history starts with a change
      return revisionType === 'ADD' ? this.added() : 'Oldest known change';
    }
    return changes ? null : 'Changed something that is not shown here';
  }
}

function nameOf(author: string | undefined): string {
  return !author ? 'Unknown' : author === 'system' ? 'Automatic' : author;
}
