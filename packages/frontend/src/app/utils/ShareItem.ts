import type { ShareTarget } from "./ShareTarget";

export type ShareItem = Exclude<ShareTarget, { type: "ALL_RECIPES" }>;
