import express from 'express';
import healthRouter from './routes/health.routes.js';

export function createApp() {
  const app = express();

  app.use(express.json());
  app.use('/api/health', healthRouter);

  app.use((req, res) => {
    res.status(404).json({
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    });
  });

  return app;
}
