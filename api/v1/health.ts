export default function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: 'Solo se permite GET en este endpoint.',
      },
    });
  }

  return res.status(200).json({
    status: 'ok',
    service: 'aguacontrol-api',
    version: '2.9.0',
    timestamp: new Date().toISOString(),
  });
}
