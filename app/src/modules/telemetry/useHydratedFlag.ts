'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { usePostHog } from 'posthog-js/react';

/**
 * Is a PostHog feature flag on? False while the page hydrates, then the real value.
 *
 * posthog-js's own `useFeatureFlagEnabled` answers from flags cached in the
 * browser on the very first render. The server HTML never has them, so on a
 * returning visit React found markup the server did not send and threw a
 * hydration error (#418 on /practice). Use this one in anything server-rendered.
 */
export function useHydratedFlag(flag: string): boolean {
  const ph = usePostHog();
  const subscribe = useCallback(
    (onChange: () => void) => ph?.onFeatureFlags(onChange) ?? (() => {}),
    [ph],
  );
  const read = useCallback(() => ph?.isFeatureEnabled(flag) === true, [ph, flag]);
  return useSyncExternalStore(subscribe, read, () => false);
}
