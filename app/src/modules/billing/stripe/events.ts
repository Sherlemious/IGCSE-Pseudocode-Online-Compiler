import { Prisma } from '@prisma/client';
import { prisma } from '@/shared/db';

/**
 * Stripe retries webhooks and does not guarantee order. Same guards as
 * `paddle/webhookEvents.ts`: a redelivery never applies twice. (Staleness and
 * "other subscription" checks are shared from there.)
 */

/** Record the event as being handled. False when it was already recorded. */
export async function claimStripeEvent(id: string, type: string, occurredAt: Date): Promise<boolean> {
  try {
    await prisma.stripeEvent.create({ data: { id, type, occurredAt } });
    return true;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return false;
    throw e;
  }
}

/** Forget a claim whose handling failed, so Stripe's retry is processed. */
export async function releaseStripeEvent(id: string): Promise<void> {
  await prisma.stripeEvent.deleteMany({ where: { id } });
}
