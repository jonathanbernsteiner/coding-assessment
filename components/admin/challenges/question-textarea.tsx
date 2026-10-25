"use client";

import { type TextareaHTMLAttributes, useEffect, useLayoutEffect, useRef } from "react";
import { classNames } from "../ui/class-names.ts";

/** The box is border-box: the height is the text's scroll height plus the borders, or the last line loses 2 px. */
function fitToText(element: HTMLTextAreaElement | null): void {
  if (element === null) return;
  element.style.height = "auto";
  const borders = element.offsetHeight - element.clientHeight;
  element.style.height = `${element.scrollHeight + borders}px`;
}

/** A textarea that grows with its text, so a question is never cut: one line for a short one, as many as it takes for a long one. */
export function AutoGrowTextarea({ className, value, onChange, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => fitToText(ref.current), [value]);
  // The text reflows once the webfont arrives or the column changes width: measure again then.
  useEffect(() => {
    const element = ref.current;
    if (element === null) return undefined;
    const refit = () => fitToText(element);
    document.fonts?.ready.then(refit, () => undefined);
    const observer = new ResizeObserver(refit);
    observer.observe(element.parentElement ?? element);
    window.addEventListener("resize", refit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", refit);
    };
  }, []);
  return <textarea {...rest} ref={ref} rows={1} value={value} onChange={onChange} className={classNames("ui-input", "ui-textarea", "ui-textarea--grow", className)} />;
}
