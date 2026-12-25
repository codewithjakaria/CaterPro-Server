import { createApp } from './src/app.js';
import { getEnv } from './src/config/env.js';

const env = getEnv();
const app = createApp(env);

app.listen(env.port, () => {
  console.log(`CaterPro server is listening on port ${env.port}.`);
});
