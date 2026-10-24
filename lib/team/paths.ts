/** Where the team pages live. The setup page is the only one under /r, next to the login, that needs no login. */
import { settingsPath } from "../admin/settings.ts";

export const SETUP_PATH = "/r/setup";
export const TEAM_PATH = settingsPath("team");
