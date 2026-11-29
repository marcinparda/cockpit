import type { UserInfoResponse } from '@cockpit-app/api-types';
import type { useUser } from '../hooks/useUser';

type UseUserResult = ReturnType<typeof useUser>;

/**
 * A `useUser()` result for specs: `data` is the signed-in user, `undefined`
 * when signed out. Only `data` and `isLoading` are set.
 */
export function createUseUserResultMock(
  data: Partial<UserInfoResponse> | undefined,
  isLoading = false,
): UseUserResult {
  return { isLoading, data } as unknown as UseUserResult;
}
