import { components } from './lib/openapi-types';
type ApiTypes = components['schemas'];

// Named exports for each schema type
export type LoginResponse = ApiTypes['LoginResponse'];
export type Permission = ApiTypes['Permission'];
export type SimpleRefreshResponse = ApiTypes['SimpleRefreshResponse'];
export type UserInfoResponse = ApiTypes['UserInfoResponse'];
export type VapidPublicKeyResponse = ApiTypes['VapidPublicKeyResponse'];
export type TileResponse = ApiTypes['TileResponse'];
export type MagicLinkAvailabilityResponse =
  ApiTypes['MagicLinkAvailabilityResponse'];
export type MagicLinkRequestBody = ApiTypes['MagicLinkRequestBody'];
export type MagicLinkRequestResponse = ApiTypes['MagicLinkRequestResponse'];
export type MagicLinkPreviewResponse = ApiTypes['MagicLinkPreviewResponse'];
export type MagicLinkRedeemBody = ApiTypes['MagicLinkRedeemBody'];
export type MagicLinkRedeemCodeBody = ApiTypes['MagicLinkRedeemCodeBody'];
export type MagicLinkRedeemResponse = ApiTypes['MagicLinkRedeemResponse'];
export type NarratorGameResponse = ApiTypes['GameResponse'];
export type NarratorRecordingResponse = ApiTypes['RecordingResponse'];
export type NarratorNameChange = ApiTypes['NameChange'];
export type NarratorRecordingOrder = ApiTypes['RecordingOrder'];
