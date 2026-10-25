import { Input } from "../ui/field.tsx";

interface NumberInputProps {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly value: number;
  readonly title?: string;
  readonly onChange: (value: string) => void;
}

/** The short number box of a settings row (hours, minutes, days, seconds). */
export function NumberInput({ label, min, max, value, title, onChange }: NumberInputProps) {
  return <Input className="ui-input--short" type="number" aria-label={label} min={min} max={max} step={1} value={value} title={title} onChange={(event) => onChange(event.target.value)} />;
}
