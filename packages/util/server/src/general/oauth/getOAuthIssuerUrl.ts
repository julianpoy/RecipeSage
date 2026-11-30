import { config } from "../config";
import { OAUTH_MOUNT_PATH } from "./OAUTH_MOUNT_PATH";

export const getOAuthIssuerUrl = () =>
  `${config.api.publicUrl}${OAUTH_MOUNT_PATH}`;
