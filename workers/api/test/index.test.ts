import { describe, expect, it } from 'vitest';
import app from '../src/index';

describe('api worker', () => {
  it('reports healthy', async () => {
    const response = await app.request('/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it('returns a translatable error code for unknown routes', async () => {
    const response = await app.request('/nope');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not_found' });
  });
});
