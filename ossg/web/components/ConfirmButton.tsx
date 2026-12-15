"use client";

/** A button that asks once more, in place, before it does something for good. */
import { useState } from "react";
import { Button } from "@/ossg/host/web/ui";

export function ConfirmButton({
  label,
  question,
  confirmLabel,
  variant = "outline",
  disabled,
  onConfirm,
}: {
  label: string;
  question: string;
  confirmLabel: string;
  variant?: "default" | "outline" | "ghost";
  disabled?: boolean;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button
        type="button"
        variant={variant}
        disabled={disabled}
        onClick={() => setAsking(true)}
      >
        {label}
      </Button>
    );
  }
  return (
    <div role="group" aria-label={label} className="space-y-2">
      <p className="text-sm font-medium">{question}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={disabled}
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          {confirmLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setAsking(false)}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
