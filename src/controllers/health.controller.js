export function getHealth(_req, res) {
  res.status(200).json({
    status: 'ok',
    message: 'CaterPro server is running.',
  });
}
