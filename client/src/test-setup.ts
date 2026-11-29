// src/test-setup.ts
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// remove what a test rendered before the next test starts.
// Testing Library does it by itself only when vitest "globals" is on (it isn't here).
afterEach(() => {
    cleanup();
});
