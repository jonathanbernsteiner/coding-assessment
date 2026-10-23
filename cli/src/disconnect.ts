import { aliasFor, type ClientPaths } from "./paths.ts";
import { connectedAliases, removeHost } from "./ssh-config-file.ts";

/** Open editor sessions keep running until closed. */
export async function disconnect(paths: ClientPaths, token: string | null): Promise<readonly string[]> {
  const aliases = token === null ? await connectedAliases(paths) : [aliasFor(token)];
  await aliases.reduce((previous, alias) => previous.then(() => removeHost(paths, alias)), Promise.resolve());
  return aliases;
}
