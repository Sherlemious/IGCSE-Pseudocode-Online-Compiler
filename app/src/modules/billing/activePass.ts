/**
 * True while a one-time session pass is running. A pass is paid for up front,
 * so a subscription that ends or changes must not take it away.
 */
export function hasActivePass(
  user: { planTier?: string | null; planExpiresAt?: Date | null },
  now: Date = new Date(),
): boolean {
  return Boolean(user.planTier?.startsWith('student-') && user.planExpiresAt && user.planExpiresAt > now);
}
