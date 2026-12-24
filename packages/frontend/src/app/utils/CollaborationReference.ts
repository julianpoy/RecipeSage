import type { Collaboration } from "./Collaboration";

export type CollaborationReference = Pick<
  Collaboration,
  "type" | "id" | "title"
>;
