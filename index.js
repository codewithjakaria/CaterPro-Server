import { createApp } from './src/app.js';
import { getEnv } from './src/config/env.js';

const { port } = getEnv();
const app = createApp();

app.listen(port, () => {
  console.log(`CaterPro server is listening on port ${port}.`);
});
