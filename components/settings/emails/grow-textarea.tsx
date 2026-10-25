"use client";

import { type RefObject, type TextareaHTMLAttributes, useLayoutEffect } from "react";
import { classNames } from "../../admin/ui/class-names.ts";

interface GrowTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  readonly ref: RefObject<HTMLTextAreaElement | null>;
  readonly value: string;
}

/** A plain sans-serif textarea that grows with its text, so nothing is cut or needs scrolling inside. */
export function GrowTextarea({ ref, value, className, ...rest }: GrowTextareaProps) {
  useLayoutEffect(() => {
    const area = ref.current;
    if (area === null) return;
    area.style.height = "auto";
    area.style.height = `${area.scrollHeight}px`;
  }, [ref, value]);
  return <textarea {...rest} ref={ref} value={value} rows={4} className={classNames("ui-input", "ui-textarea", "emails-body", className)} />;
}
