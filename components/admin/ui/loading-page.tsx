import "./loading.css";
import { UI_TEXT } from "./texts.ts";

/** Enough rows to stand in for a list or a card stack while the page streams in. */
const PLACEHOLDER_ROWS = 6;

interface LoadingPageProps {
  /** True (default): a topbar strip stands in for the page's crumbs; false inside a frame that paints its own header (Settings). */
  readonly hasTopbar?: boolean;
}

/**
 * What a page shows while its data loads (app/r/.../loading.tsx): the shell has painted already, this
 * is a quiet placeholder in the page's place so the sidebar and the frame never wait for storage.
 */
export function LoadingPage({ hasTopbar = true }: LoadingPageProps) {
  return (
    <div className="dx-page dx-loading" role="status" aria-live="polite" aria-label={UI_TEXT.loading}>
      {hasTopbar ? (
        <div className="dx-topbar" aria-hidden="true">
          <span className="dx-loading-bar dx-loading-bar--crumb" />
        </div>
      ) : null}
      <div className="dx-body dx-loading-body" aria-hidden="true">
        <span className="dx-loading-bar dx-loading-bar--title" />
        {Array.from({ length: PLACEHOLDER_ROWS }, (_, index) => (
          <span key={index} className="dx-loading-bar dx-loading-bar--row" />
        ))}
      </div>
    </div>
  );
}
