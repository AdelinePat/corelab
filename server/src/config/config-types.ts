export type ConfigResult<T> =
    | { readonly ok: true; readonly config: T }
    | {
          readonly ok: false;
          readonly missing: string[];
          readonly invalid: string[];
      };

export type Env = Record<string, string | undefined>;
