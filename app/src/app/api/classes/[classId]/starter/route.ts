import { route } from '@/shared/http/route';
import { enforceRateLimit } from '@/shared/http/rateLimit';
import { requireUser } from '@/modules/auth/guards';
import { ensureStarterAssignment } from '@/modules/classes/service';

/** Put one easy question on an empty class, then the Classroom slip can name it. */
export const POST = route(async (_req, { params }: RouteContext<'/api/classes/[classId]/starter'>) => {
  const user = await requireUser();
  enforceRateLimit(`class-starter:${user.id}`, { limit: 20, windowMs: 60_000 });
  const { classId } = await params;
  return ensureStarterAssignment(classId, user.id);
});
