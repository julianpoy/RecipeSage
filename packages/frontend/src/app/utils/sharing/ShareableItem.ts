import type { ShareableContent } from "./ShareableContent";

export type ShareableItem = Exclude<ShareableContent, { type: "ALL_RECIPES" }>;
