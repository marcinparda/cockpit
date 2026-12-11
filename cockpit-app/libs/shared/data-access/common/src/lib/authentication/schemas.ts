import {
  LoginResponse,
  PasswordChangeResponse,
  SimpleRefreshResponse,
  UserInfoResponse,
} from '@cockpit-app/api-types';
import { z } from 'zod';

export type LogoutResponse = {
  detail: string;
};

// create shema basing on the UserInfoResponse type
export const currentUserSchema = z
  .object({
    user_id: z.string().describe('User Id'),
    email: z.email().describe('Email'),
    is_active: z.boolean().describe('Is Active'),
    password_changed: z.boolean().describe('Password Changed'),
    created_at: z.string().describe('Created At'),
  })
  .transform((data) => data as UserInfoResponse);

export const simpleRefreshResponseSchema = z
  .object({
    detail: z.string().describe('Detail'),
  })
  .transform((data) => data as SimpleRefreshResponse);

export const loginResponseSchema = z
  .object({
    detail: z.string().describe('Detail'),
  })
  .transform((data) => data as LoginResponse);

export const logoutResponseSchema = z
  .object({
    detail: z.string().describe('Detail'),
  })
  .transform((data) => data as LogoutResponse);

export const passwordChangeResponseSchema = z
  .object({
    detail: z.string().describe('Detail'),
  })
  .transform((data) => data as PasswordChangeResponse);

export type MagicLinkRequestResponse = {
  detail: string;
  request_id: string;
};

export type MagicLinkRedeemResponse = {
  detail: string;
  redirect_uri: string | null;
};

export const magicLinkAvailabilitySchema = z.object({
  available: z.boolean().describe('Available'),
});

export const magicLinkRequestResponseSchema = z.object({
  detail: z.string().describe('Detail'),
  request_id: z.string().describe('Request Id'),
});

export const magicLinkRedeemResponseSchema = z.object({
  detail: z.string().describe('Detail'),
  redirect_uri: z.string().nullable().optional().default(null),
});

export const magicLinkPreviewSchema = z.object({
  email_hint: z.string().describe('Email Hint'),
});
