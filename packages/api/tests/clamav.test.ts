import { createServer, type AddressInfo } from 'node:net';
import { once } from 'node:events';

describe('ClamAV protocol through clamdjs', () => {
  let reply = '';
  const server = createServer(socket => {
    socket.on('data', chunk => {
      if (chunk.toString() === 'zPING\0') socket.end('PONG\0');
    });
    socket.on('end', () => {
      if (!socket.writableEnded) socket.end(reply);
    });
  });
  let client: typeof import('../src/services/clamav').clamavClient;
  const oldEnv = process.env;
  beforeAll(async () => {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    process.env = {
      ...oldEnv, CLAMAV_HOST: '127.0.0.1',
      CLAMAV_PORT: String((server.address() as AddressInfo).port), CLAMAV_TIMEOUT_MS: '1000',
    };
    client = (await import('../src/services/clamav')).clamavClient;
  });
  afterAll(() => {
    process.env = oldEnv;
    server.close();
  });

  it('pings the configured host and accepts clean NUL-terminated replies', async () => {
    expect(await client.isHealthy()).toBe(true);
    reply = 'stream: OK\0';
    expect((await client.scanBuffer(Buffer.from('fixture'))).passed).toBe(true);
    expect((await client.scanFile(__filename, 100)).passed).toBe(true);
  });
  it('extracts detections and treats unknown responses as pending', async () => {
    reply = 'stream: Test.Signature FOUND\0';
    expect(await client.scanBuffer(Buffer.from('fixture'))).toMatchObject({
      passed: false, virusName: 'Test.Signature',
    });
    reply = 'stream: read ERROR\0';
    expect(await client.scanBuffer(Buffer.from('fixture'))).toMatchObject({ passed: false, pending: true });
  });
  it('rejects oversize and missing files, and fails closed on transport errors', async () => {
    expect((await client.scanFile(__filename, 1e12)).passed).toBe(false);
    expect(await client.scanFile('', 1)).toMatchObject({ passed: false, pending: true });
    jest.spyOn(client.scanner, 'scanBuffer').mockRejectedValueOnce(new Error('disconnected'));
    expect(await client.scanBuffer(Buffer.from('fixture'))).toMatchObject({ passed: false, pending: true });
  });
});
