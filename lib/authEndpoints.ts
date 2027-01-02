const AUTHENTICATION_ENDPOINT_PATTERN =
  /\/auth\/(customer|admin|exists|refresh|logout|profile)(?:\/|$|[?#])/;
const PROTECTED_ENDPOINT_PATTERN =
  /\/(address|cart|wishlist|orders|referrals|coupons|delivery-slots)(?:\/|$|[?#])/;

export const isAuthenticationEndpoint = (url?: string) =>
  Boolean(url && AUTHENTICATION_ENDPOINT_PATTERN.test(url));

export const isProtectedEndpoint = (url?: string) =>
  Boolean(url && PROTECTED_ENDPOINT_PATTERN.test(url));
