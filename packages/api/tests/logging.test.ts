import { Hono } from 'hono';
import { errorHandler, requestLogger } from '../src/middleware/common';

it('keeps private paths, query tokens and upstream errors out of request logs', async () => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const app = new Hono();
    app.use('*', requestLogger);
    app.onError(errorHandler);
    app.get('/download/:id', c => c.text('ok'));
    app.get('/error', () => { throw new Error('private@example.org'); });
    expect((await app.request('/download/private?key=private')).status).toBe(200);
    expect((await app.request('/error?signature=private')).status).toBe(500);
    expect(log).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledTimes(1);
    expect(JSON.stringify([log.mock.calls, error.mock.calls])).not.toContain('private');
  } finally {
    log.mockRestore();
    error.mockRestore();
  }
});
