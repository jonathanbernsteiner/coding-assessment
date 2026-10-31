
interface IdeFrameProps {
  /** The IDE's link with its connection token. */
  readonly url: string;
}

/**
 * "YOUR CODE" in the browser IDE (the strip says only that): the workspace's VS Code on the submitted repo, README.md
 * open and a terminal below. No referrer, so the record page's link never reaches the sandbox.
 */
export function IdeFrame({ url }: IdeFrameProps) {
  return (
    <section className="ide-frame" aria-label="Your submission">
      <div className="ide-bar">
        <p className="panel-label">Your submission</p>
      </div>
      <iframe src={url} title="Browser IDE" allow="clipboard-read; clipboard-write" referrerPolicy="no-referrer" />
    </section>
  );
}
