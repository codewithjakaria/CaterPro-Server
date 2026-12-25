import { createApp } from './src/app.js';
import { connectDatabase } from './src/config/database.js';
import { getEnv } from './src/config/env.js';

async function startServer() {
  const env = getEnv();
  const { client, database } = await connectDatabase(env);
  const app = createApp(env, database);
  const server = app.listen(env.port, () => {
    console.log(`CaterPro server is listening on port ${env.port}.`);
  });

  server.on('error', async (error) => {
    console.error(`Server could not start: ${error.message}`);
    await client.close();
    process.exitCode = 1;
  });

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      server.close(async () => {
        await client.close();
        console.log('CaterPro server stopped.');
      });
    });
  }
}

startServer().catch((error) => {
  console.error(`CaterPro could not start: ${error.message}`);
  process.exitCode = 1;
});
