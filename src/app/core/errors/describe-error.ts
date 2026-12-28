import { HttpErrorResponse } from '@angular/common/http';

export function hasStatus(error: unknown, ...statuses: number[]): boolean {
  return error instanceof HttpErrorResponse && statuses.includes(error.status);
}

/** What to tell the user about a failure that a page has no better words for. */
export function describeError(error: unknown): string {
  return hasStatus(error, 0)
    ? 'The server cannot be reached. Please check your connection and try again.'
    : 'Something went wrong on the server. Please try again.';
}
