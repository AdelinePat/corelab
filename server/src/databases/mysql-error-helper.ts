import type {
    QueryError,
} from 'mysql2/promise';

export function hasNoReference(err: unknown): err is QueryError {
    return (
        err instanceof Error &&
        'code' in err &&
        err.code === 'ER_NO_REFERENCED_ROW_2'
    );
}

export function isDuplicateEntry(err: unknown): err is QueryError {
    return err instanceof Error && 'code' in err && err.code === 'ER_DUP_ENTRY';
}
