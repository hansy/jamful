export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * True when a D1 statement failed on a UNIQUE or PRIMARY KEY constraint. Other
 * constraint failures (CHECK, NOT NULL, FOREIGN KEY) are bugs, not races, and
 * must not be mistaken for one.
 */
export function isUniqueViolation(error: unknown): boolean {
  return /UNIQUE constraint failed|PRIMARY KEY constraint failed|SQLITE_CONSTRAINT_(UNIQUE|PRIMARYKEY)/i.test(
    errorMessage(error),
  );
}

export function uniqueViolationColumn(error: unknown): string | null {
  const match = errorMessage(error).match(/UNIQUE constraint failed: ([\w.]+)/i);
  return match?.[1] ?? null;
}
