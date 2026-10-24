import { redirect } from "next/navigation";
import { defaultRolePath } from "../../../lib/challenges/roles.ts";

/** The old company invite page: the board now lives on its role's page. */
export default function InvitesPage() {
  redirect(defaultRolePath());
}
