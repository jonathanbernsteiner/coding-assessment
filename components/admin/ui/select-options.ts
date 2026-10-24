import { Children, isValidElement, type ReactNode } from "react";

/** One choice of a Select: what is stored and what the person reads. */
export interface SelectOption {
  readonly value: string;
  readonly label: string;
  readonly isDisabled?: boolean;
}

/** What an `<option>` child carries; the custom dropdown reads its value and text. */
interface OptionElementProps {
  readonly value?: string | number | readonly string[];
  readonly disabled?: boolean;
  readonly children?: ReactNode;
}

const textOf = (node: ReactNode): string => {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  return "";
};

/** The `<option>` children of a Select as plain options, in order; anything else is skipped. */
export function optionsOfChildren(children: ReactNode): readonly SelectOption[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement<OptionElementProps>(child) || child.type !== "option") return [];
    const label = textOf(child.props.children);
    const value = child.props.value === undefined ? label : String(child.props.value);
    return [{ value, label, isDisabled: child.props.disabled === true }];
  });
}

/** The option that is picked: the value given, else the first enabled one. */
export function selectedOption(options: readonly SelectOption[], value: string | undefined): SelectOption | null {
  const picked = value === undefined ? undefined : options.find((option) => option.value === value);
  return picked ?? options.find((option) => option.isDisabled !== true) ?? options[0] ?? null;
}

/** Type-ahead: the next enabled option after `from` whose label starts with the letters typed, wrapping around. */
export function optionStartingWith(options: readonly SelectOption[], typed: string, from: number): number | null {
  if (typed === "") return null;
  const needle = typed.toLowerCase();
  const count = options.length;
  for (let step = 1; step <= count; step += 1) {
    const index = (from + step) % count;
    const option = options[index];
    if (option !== undefined && option.isDisabled !== true && option.label.toLowerCase().startsWith(needle)) return index;
  }
  return null;
}
