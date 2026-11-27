import { useEffect, useState } from "react";
import { Input } from "@/client/components/ui/input";

/** A number input that commits each valid value as it is typed. */
export function NumField({
  value,
  onCommit,
  min = -1000,
  max = 1000,
  step = 0.1,
  label,
  testId,
  className,
  commitOn = "change",
}: {
  value: number;
  onCommit: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  testId?: string;
  className?: string;
  commitOn?: "change" | "enter";
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => {
    if (Number(draft) !== value) setDraft(String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const commit = (text: string) => {
    const n = Number(text);
    if (text.trim() !== "" && Number.isFinite(n) && n >= min && n <= max && n !== value) onCommit(n);
  };
  return (
    <Input
      type="number"
      inputMode="decimal"
      aria-label={label}
      title={label}
      data-testid={testId}
      className={className ?? "h-8 px-2 text-sm"}
      value={draft}
      step={step}
      min={min}
      max={max}
      onChange={(e) => {
        setDraft(e.target.value);
        if (commitOn === "change") commit(e.target.value);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
      }}
      onBlur={(e) => commit(e.target.value)}
    />
  );
}
