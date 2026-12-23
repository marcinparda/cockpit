import { baseApi } from '../api/baseApi';
import { AUTHENTICATION_ENDPOINTS } from './endpoints';
import {
  currentUserSchema,
  LogoutResponse,
  magicLinkAvailabilitySchema,
  magicLinkPreviewSchema,
  magicLinkRedeemResponseSchema,
  magicLinkRequestResponseSchema,
  logoutResponseSchema,
  passwordChangeResponseSchema,
  simpleRefreshResponseSchema,
} from './schemas';
import {
  LoginResponse,
  MagicLinkAvailabilityResponse,
  MagicLinkPreviewResponse,
  MagicLinkRedeemBody,
  MagicLinkRedeemCodeBody,
  MagicLinkRedeemResponse,
  MagicLinkRequestBody,
  MagicLinkRequestResponse,
  PasswordChangeRequest,
  PasswordChangeResponse,
  SimpleRefreshResponse,
  UserInfoResponse,
} from '@cockpit-app/api-types';

export async function login(
  email: string,
  password: string,
): Promise<LoginResponse> {
  return await baseApi.postRequest(
    AUTHENTICATION_ENDPOINTS.login(),
    simpleRefreshResponseSchema,
    {
      email,
      password,
    },
  );
}

export async function getCurrentUser(withRedirect = true) {
  return await baseApi.getRequest<UserInfoResponse>(
    AUTHENTICATION_ENDPOINTS.user(),
    currentUserSchema,
    withRedirect,
  );
}

export async function refreshAccessToken() {
  return await baseApi.postRequest<SimpleRefreshResponse, object>(
    AUTHENTICATION_ENDPOINTS.refresh(),
    simpleRefreshResponseSchema,
    {},
    false,
  );
}

export async function logout() {
  return await baseApi.postRequest<LogoutResponse, object>(
    AUTHENTICATION_ENDPOINTS.logout(),
    logoutResponseSchema,
    {},
  );
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
) {
  return baseApi.postRequest<PasswordChangeResponse, PasswordChangeRequest>(
    AUTHENTICATION_ENDPOINTS.changePassword(),
    passwordChangeResponseSchema,
    {
      current_password: currentPassword,
      new_password: newPassword,
    },
  );
}

export async function getMagicLinkAvailability(): Promise<boolean> {
  const { available } = await baseApi.getRequest<MagicLinkAvailabilityResponse>(
    AUTHENTICATION_ENDPOINTS.magicLinkAvailability(),
    magicLinkAvailabilitySchema,
    false,
  );
  return available;
}

export async function requestMagicLink(
  email: string,
  redirectUri: string | null,
): Promise<MagicLinkRequestResponse> {
  return baseApi.postRequest<MagicLinkRequestResponse, MagicLinkRequestBody>(
    AUTHENTICATION_ENDPOINTS.magicLinkRequest(),
    magicLinkRequestResponseSchema,
    { email, redirect_uri: redirectUri },
  );
}

export async function redeemMagicLink(
  token: string,
): Promise<MagicLinkRedeemResponse> {
  return baseApi.postRequest<MagicLinkRedeemResponse, MagicLinkRedeemBody>(
    AUTHENTICATION_ENDPOINTS.magicLinkRedeem(),
    magicLinkRedeemResponseSchema,
    { token },
  );
}

export async function redeemMagicLinkCode(
  requestId: string,
  code: string,
): Promise<MagicLinkRedeemResponse> {
  return baseApi.postRequest<MagicLinkRedeemResponse, MagicLinkRedeemCodeBody>(
    AUTHENTICATION_ENDPOINTS.magicLinkRedeemCode(),
    magicLinkRedeemResponseSchema,
    { request_id: requestId, code },
  );
}

/** The masked email a link signs in, without using the link up. */
export async function previewMagicLink(token: string): Promise<string> {
  const { email_hint } = await baseApi.postRequest<
    MagicLinkPreviewResponse,
    MagicLinkRedeemBody
  >(AUTHENTICATION_ENDPOINTS.magicLinkPreview(), magicLinkPreviewSchema, {
    token,
  });
  return email_hint;
}
