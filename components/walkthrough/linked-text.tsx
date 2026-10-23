import { Fragment } from "react";

/** Splitting on a capturing group puts every URL at an odd index. */
const URL_PATTERN = /(https?:\/\/[^\s]+)/;

/** Question text with its links clickable; they open in a new tab so the recording page stays. */
export function LinkedText({ text }: { readonly text: string }) {
  return (
    <>
      {text.split(URL_PATTERN).map((part, index) =>
        index % 2 === 1 ? (
          <a key={index} href={part} target="_blank" rel="noopener noreferrer">
            {part}
          </a>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  );
}
