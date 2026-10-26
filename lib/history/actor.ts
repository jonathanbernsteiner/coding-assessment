import { z } from "zod";

const MAX_ACTOR_ID_LENGTH = 200;
const MAX_ACTOR_NAME_LENGTH = 200;

/** A team member acting on the company side: who wrote a note, decided, invited or extended. */
export const actorSchema = z.object({
  id: z.string().trim().min(1).max(MAX_ACTOR_ID_LENGTH),
  name: z.string().trim().min(1).max(MAX_ACTOR_NAME_LENGTH),
});
export type Actor = z.infer<typeof actorSchema>;

/** Everyone behind the one shared reviewer password, until team logins name each person. */
export const SHARED_REVIEWER: Actor = { id: "reviewer", name: "Reviewer" };
