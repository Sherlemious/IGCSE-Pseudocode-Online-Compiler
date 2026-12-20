import { expect, it, vi } from 'vitest';
import { PUT } from './route';
import { savePlaygroundSnapshot } from '@/modules/compiler/playgroundRepo';

vi.mock('@/modules/auth/guards', () => ({ requireUser: async () => ({ id: 'current' }) }));
vi.mock('@/modules/compiler/playgroundRepo', () => ({ savePlaygroundSnapshot: vi.fn() }));

it('rejects queued saves after switching accounts', async () => {
  const res = await PUT(new Request('http://localhost/api/playground', {
    method: 'PUT',
    body: JSON.stringify({ userId: 'previous', code: 'OUTPUT 1' }),
  }));
  expect(res.status).toBe(409);
  expect(savePlaygroundSnapshot).not.toHaveBeenCalled();
});
