import { getAppUrl } from "../getAppUrl";

export const getOAuthErrorPageUrl = (errorCode?: string) =>
  errorCode
    ? getAppUrl(`/oauth/error?${new URLSearchParams({ code: errorCode })}`)
    : getAppUrl("/oauth/error");
