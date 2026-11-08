import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import type { NewClassRoom, ClassRoom } from './class-types';

export function toNewClass(row: RowDataPacket): NewClassRoom {
    return {
        name: row.name,
    };
}

export function toClass(row: RowDataPacket): ClassRoom {
    return {
        ...toNewClass(row),
        id: row.id,
    };
}
