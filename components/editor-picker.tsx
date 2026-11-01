"use client";

import { useCallback } from "react";
import { type ClientSource, DEFAULT_EDITOR, EDITORS, type EditorId, OPERATING_SYSTEMS } from "../lib/editor-commands.ts";
import { DesktopCommands } from "./desktop-commands.tsx";
import { Dropdown } from "./dropdown.tsx";
import { ExternalLinkIcon } from "./icons.tsx";
import { useOsChoice } from "./use-os-choice.ts";
import { useStoredChoice } from "./use-stored-choice.ts";

const EDITOR_IDS = EDITORS.map(({ id }) => id);

interface EditorPickerProps {
  readonly token: string;
  /** Opens the browser editor through the app, which starts the clock on the first open. */
  readonly openHref: string;
  readonly source: ClientSource;
  /** False when this workspace has no SSH (desktop editors cannot connect). */
  readonly hasDesktopAccess: boolean;
  /** A submit or reset is under way: Open workspace is greyed out. */
  readonly isLocked?: boolean;
  /** Setup › Desktop editors off: Browser is the only editor offered. */
  readonly isBrowserOnly?: boolean;
}

/** Open workspace: a button that posts to the open route in a new tab (it starts the clock), greyed out while a submit or reset runs. */
export function OpenWorkspace({ href, isLocked }: { readonly href: string; readonly isLocked: boolean }) {
  if (isLocked) {
    return (
      <button type="button" className="button primary start" disabled>
        Open workspace
        <ExternalLinkIcon />
      </button>
    );
  }
  // A POST, not a link: starting the clock never happens on a GET a link scanner or prefetch could send.
  return (
    <form className="start" method="post" action={href} target="_blank" rel="noopener noreferrer">
      <button type="submit" className="button primary start">
        Open workspace
        <ExternalLinkIcon />
      </button>
    </form>
  );
}

/**
 * Step 1: an editor dropdown (VS Code default, Cursor, Browser, SSH) and an OS dropdown
 * for the commands. With Desktop editors off the browser is the only editor, so there is nothing to
 * choose: Open workspace stands alone.
 */
export function EditorPicker({ isBrowserOnly = false, ...props }: EditorPickerProps) {
  if (isBrowserOnly) {
    return (
      <div className="editor-picker">
        <OpenWorkspace href={props.openHref} isLocked={props.isLocked ?? false} />
      </div>
    );
  }
  return <DesktopEditorPicker {...props} />;
}

function DesktopEditorPicker({ token, openHref, source, hasDesktopAccess, isLocked = false }: Omit<EditorPickerProps, "isBrowserOnly">) {
  const defaultEditor = useCallback((): EditorId => DEFAULT_EDITOR, []);
  const [editor, setEditor] = useStoredChoice("editor", EDITOR_IDS, defaultEditor);
  const [os, setOs] = useOsChoice();
  const isBrowser = editor === "browser";

  return (
    <div className="editor-picker">
      {/* Browser: Open workspace on the dropdown's line; a desktop editor: the OS dropdown there. */}
      <div className="pickers">
        <Dropdown label="Editor" options={EDITORS} value={editor} onChange={setEditor} />
        {isBrowser ? <OpenWorkspace href={openHref} isLocked={isLocked} /> : <Dropdown label="Operating system" options={OPERATING_SYSTEMS} value={os} onChange={setOs} />}
      </div>
      {!isBrowser && hasDesktopAccess ? <DesktopCommands token={token} editor={editor} os={os} source={source} /> : null}
      {!isBrowser && !hasDesktopAccess ? (
        <p className="muted">Desktop editors are not available for this workspace. Please use Browser, or Reset workspace to get a new one.</p>
      ) : null}
    </div>
  );
}
