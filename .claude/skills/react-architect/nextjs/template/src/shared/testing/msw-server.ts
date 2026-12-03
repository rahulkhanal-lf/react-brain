import { setupServer } from 'msw/node';

// Start empty; each feature's testing/*.handlers.ts is added per test file via server.use(...).
export const server = setupServer();
