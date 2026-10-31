import { describe, it, expect, beforeEach } from 'vitest';
import { createClass } from './class-service';
import type { Pool } from 'mysql2/promise';
import { vi } from 'vitest';
import { saveNewClass } from './class-repository';
import { InvalidClassNameError, ClassAlreadyExistsError } from './class-error';

const pool = {} as Pool;
vi.mock('./class-repository', () => ({
    saveNewClass: vi.fn(),
}));

beforeEach(() => {
    vi.clearAllMocks();
});

describe('createClass', () => {
    it('should trim and collapse whitespaces', async () => {
        // Arrange
        const name = 'name   with\t whitespaces  ';
        vi.mocked(saveNewClass).mockResolvedValue(1);

        // Act
        const classroom = await createClass(pool, name);

        // Assert
        expect(saveNewClass).toHaveBeenCalledWith(pool, {
            name: 'name with whitespaces',
        });
        expect(classroom).toEqual({ id: 1, name: 'name with whitespaces' });
    });

    it.each(['', '   '])(
        'should throw InvalidClassNameError when classname is empty or whitespace only, value: %s',
        async (name) => {
            // Act & Assert
            await expect(createClass(pool, name)).rejects.toBeInstanceOf(
                InvalidClassNameError,
            );
            expect(saveNewClass).not.toHaveBeenCalled();
        },
    );

    it('should throw InvalidClassNameError when classname is over 255 characters', async () => {
        // Arrange
        const name = 'a'.repeat(256);
        // Act & Assert
        await expect(createClass(pool, name)).rejects.toBeInstanceOf(
            InvalidClassNameError,
        );
        expect(saveNewClass).not.toHaveBeenCalled();
    });

    it('should accept a classname of 255 characters', async () => {
        // Arrange
        const name = 'a'.repeat(255);
        vi.mocked(saveNewClass).mockResolvedValue(1);

        // Act
        const classroom = await createClass(pool, name);

        // Assert
        expect(saveNewClass).toHaveBeenCalledWith(pool, {
            name,
        });
        expect(classroom).toEqual({ id: 1, name });
    });

    it('should propagate ClassAlreadyExistsError when the class already exists', async () => {
        // Arrange
        const name = 'random classname';
        vi.mocked(saveNewClass).mockRejectedValue(
            new ClassAlreadyExistsError(name),
        );
        // Act & Assert
        await expect(createClass(pool, name)).rejects.toBeInstanceOf(
            ClassAlreadyExistsError,
        );
        expect(saveNewClass).toHaveBeenCalledWith(pool, { name });
    });
});
