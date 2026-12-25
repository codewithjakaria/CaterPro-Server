export function createReadinessController(database) {
  return async function checkReadiness(_req, res) {
    try {
      await database.command({ ping: 1 });

      return res.status(200).json({
        status: 'ready',
        database: 'connected',
      });
    } catch (error) {
      console.error(`Database readiness check failed: ${error.name}`);

      return res.status(503).json({
        status: 'not_ready',
        database: 'unavailable',
      });
    }
  };
}
