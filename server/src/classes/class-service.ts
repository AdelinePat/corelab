import { InvalidClassNameError } from './class-error';
import { saveNewClass } from './class-repository';
import type { Pool } from 'mysql2/promise';
import type { ClassRoom } from './class-types';

export async function createClass(
    pool: Pool,
    rawClassName: string,
): Promise<ClassRoom> {
    const className = rawClassName.trim();
    const newClass = { name: className.replace(/\s+/g, ' ') };

    if (newClass.name.length === 0 || newClass.name.length > 255)
        throw new InvalidClassNameError();

    const id = await saveNewClass(pool, newClass);

    return { id, name: newClass.name };
}
