// Serve the built frontend and API together, without a development watcher.
process.env.NODE_ENV ??= 'production';
const { startServer } = await import('../server.ts');
await startServer();
