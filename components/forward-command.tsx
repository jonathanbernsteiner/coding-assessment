"use client";

import { type ClientSource, forwardCommand } from "../lib/editor-commands.ts";
import { CommandLine } from "./command-line.tsx";
import { useOsChoice } from "./use-os-choice.ts";

interface ForwardCommandProps {
  readonly source: ClientSource;
  readonly token: string;
}

/** The port forwarding line, written for the OS step 1 shows commands for (npx.cmd on Windows, where PowerShell refuses npx.ps1). */
export function ForwardCommand({ source, token }: ForwardCommandProps) {
  const [os] = useOsChoice();
  return <CommandLine command={forwardCommand(source, token, os)} />;
}
