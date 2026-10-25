import { Fragment } from "react";

const WORD_SEPARATOR = " ";
/** Words this long are a URL or the token: they may break inside, so a phone shows them whole. */
const LONG_WORD_CHARS = 24;

/**
 * The command word by word. Short words never break (never inside a flag such as `--ide`), so a
 * narrow box wraps at the spaces; a long word (the URL, the token) breaks inside only when it is
 * wider than the box on a line of its own.
 * Selecting the text gives the command back exactly, spaces included.
 */
export function CommandText({ command }: { readonly command: string }) {
  return (
    <code className="command-text">
      {command.split(WORD_SEPARATOR).map((word, index) => (
        <Fragment key={index}>
          {index === 0 ? null : WORD_SEPARATOR}
          <span className={word.length >= LONG_WORD_CHARS ? "command-word is-long" : "command-word"}>{word}</span>
        </Fragment>
      ))}
    </code>
  );
}
