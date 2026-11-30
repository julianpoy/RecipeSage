import { config } from "../config";
import { MCP_MOUNT_PATH } from "./MCP_MOUNT_PATH";

export const getMcpResourceUrl = () =>
  `${config.api.publicUrl}${MCP_MOUNT_PATH}`;
