import { OAUTH_SCOPES, type OAuthScope } from "@recipesage/util/shared";
import { getMcpResourceUrl } from "../mcp/getMcpResourceUrl";

export interface OAuthResourceServer {
  url: string;
  scopes: readonly OAuthScope[];
  accessTokenTtlSeconds: number;
  isDefaultResource: boolean;
}

const ONE_HOUR_IN_SECONDS = 60 * 60;

export const getOAuthResourceServers = (): OAuthResourceServer[] => [
  {
    url: getMcpResourceUrl(),
    scopes: OAUTH_SCOPES,
    accessTokenTtlSeconds: ONE_HOUR_IN_SECONDS,
    isDefaultResource: true,
  },
];
