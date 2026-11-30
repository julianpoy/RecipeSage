import { config } from "./config";

export const getAppUrl = (path: string) => `${config.appUi.baseUrl}/app${path}`;
