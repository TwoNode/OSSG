"use client";

import { Button } from "@/ossg/host/web/ui";
import { fieldClass } from "@/ossg/web/components/ui";

export function CommentsEditor({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="space-y-2">
      {value.map((comment, i) => (
        <div key={i} className="flex gap-2">
          <input
            className={`${fieldClass} min-w-0 flex-1`}
            aria-label={`Comment ${i + 1}`}
            maxLength={500}
            value={comment}
            onChange={(e) =>
              onChange(value.map((c, j) => (j === i ? e.target.value : c)))
            }
          />
          <Button
            type="button"
            variant="outline"
            aria-label={`Remove comment ${i + 1}`}
            onClick={() => onChange(value.filter((_, j) => j !== i))}
          >
            Remove
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        onClick={() => onChange([...value, ""])}
      >
        Add a comment
      </Button>
    </div>
  );
}
