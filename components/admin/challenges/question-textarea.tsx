"use client";

import { type TextareaHTMLAttributes, useLayoutEffect, useRef } from "react";
import { classNames } from "../ui/class-names.ts";

/** A textarea that grows with its text, so a question is never cut: one line for a short one, as many as it takes for a long one. */
export function AutoGrowTextarea({ className, value, onChange, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [value]);
  return <textarea {...rest} ref={ref} rows={1} value={value} onChange={onChange} className={classNames("ui-input", "ui-textarea", "ui-textarea--grow", className)} />;
}
