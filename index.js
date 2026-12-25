import { createApp } from './src/app.js';

const port = Number(process.env.PORT || 5000);
const app = createApp();

app.listen(port, () => {
  console.log(`CaterPro server is listening on port ${port}.`);
});
