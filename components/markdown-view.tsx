import type { ReactNode } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Links and images in candidate files must not load anything or open in this tab. */
const MARKDOWN_COMPONENTS = {
  a: ({ href, children }: { readonly href?: string; readonly children?: ReactNode }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow">
      {children}
    </a>
  ),
  img: ({ alt }: { readonly alt?: string }) => <span className="muted">[image: {alt ?? "no description"}]</span>,
};

/** Markdown from a candidate's repo, rendered safely: raw HTML is dropped, never rendered. */
export function MarkdownView({ text }: { readonly text: string }) {
  return (
    <div className="markdown">
      <Markdown remarkPlugins={[remarkGfm]} skipHtml components={MARKDOWN_COMPONENTS}>
        {text}
      </Markdown>
    </div>
  );
}
