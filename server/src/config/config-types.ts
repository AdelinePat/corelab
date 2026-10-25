export type ConfigResult<T> =
    | { readonly ok: true; readonly config: T }
    | { readonly ok: false; readonly problems: string[] };

export type Env = Record<string, string | undefined>;
