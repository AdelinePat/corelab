
export type ImportError = { line: number; message: string };

export type ImportResult<T> =
  | { ok: true; items: T[] }
  | { ok: false; errors: ImportError[] };