describe('winstonLogOptions', () => {
  it('does not configure database logging (SequelizeTransport) even outside test mode', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const mod = await import(`./winstonLog?t=${Date.now()}`);
      const transportList = mod.winstonLogOptions.transports as Array<{
        constructor?: { name?: string };
      }>;
      const hasSequelizeTransport = transportList.some(
        (t) => t?.constructor?.name === 'SequelizeTransport',
      );
      expect(hasSequelizeTransport).toBe(false);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});
