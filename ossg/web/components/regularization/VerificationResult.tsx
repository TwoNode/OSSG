"use client";

/**
 * The result of checking a plan's drawing, laid out the way Surfboard's record
 * copy result is: a verdict with the match, the traverse drawn with each leg
 * green or red, the reference coordinate, every leg (from the coordinates and as
 * written on the drawing), a bar for each leg's confidence, and the issues.
 */
import {
  confidenceTone,
  VERDICTS,
  type VerificationDetails,
} from "@/ossg/domain/verificationDetails";
import type { VerificationView } from "@/ossg/domain/cases";
import { traverseDrawing } from "@/ossg/web/components/regularization/traverseShape";

type Result = Pick<VerificationView, "status" | "score" | "problems"> & {
  current?: boolean;
  details?: VerificationDetails | null;
};

const BANNER = {
  success:
    "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200",
  warning:
    "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
  error:
    "border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200",
} as const;

const BAR = {
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  error: "bg-red-500",
} as const;

const heading =
  "mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground";

function Traverse({ details }: { details: VerificationDetails }) {
  const drawing = traverseDrawing(details);
  if (!drawing) return null;
  return (
    <div>
      <h4 className={heading}>Traverse</h4>
      <svg
        role="img"
        aria-label="The plan's boundary, each side green where the drawing agrees and red where it does not"
        viewBox={`0 0 ${drawing.width} ${drawing.height}`}
        className="max-h-60 w-full rounded-lg border border-border bg-slate-950"
      >
        {drawing.segments.map((segment, i) =>
          segment ? (
            <line
              key={i}
              {...segment}
              stroke={
                details.legs[i].accepted
                  ? "#10b981"
                  : details.legs[i].writtenBearing === null &&
                      details.legs[i].writtenDistance === null
                    ? "#64748b"
                    : "#ef4444"
              }
              strokeWidth={3}
              strokeLinecap="round"
            />
          ) : null
        )}
        {drawing.corners.map((c) => (
          <g key={c.label}>
            <circle cx={c.x} cy={c.y} r={4} fill="#10b981" />
            <text
              x={c.x + 7}
              y={c.y - 6}
              fontSize={10}
              fill="#cbd5e1"
              fontFamily="monospace"
            >
              {c.label}
            </text>
          </g>
        ))}
      </svg>
      <p className="mt-1 flex flex-wrap gap-x-4 text-xs text-muted-foreground">
        <span>Green: agrees with the drawing</span>
        <span>Red: does not</span>
        <span>Grey: not found on the drawing</span>
      </p>
    </div>
  );
}

const degrees = (value: number | null) =>
  value === null ? "-" : `${value.toFixed(4)}°`;
const metres = (value: number | null) =>
  value === null ? "-" : `${value.toFixed(2)} m`;

export function VerificationResult({ result }: { result: Result }) {
  const verdict = VERDICTS[result.status];
  const { details } = result;
  const issues = [...result.problems, ...(details?.notes ?? [])];

  return (
    <div className="space-y-4">
      <div
        className={`rounded-xl border px-4 py-3 ${BANNER[verdict.tone]}`}
        role="status"
      >
        <p className="font-bold">{verdict.label}</p>
        {result.score != null && (
          <p className="text-sm opacity-80">
            Overall match: {Math.round(result.score)}%
          </p>
        )}
      </div>
      {result.current === false && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          The plan changed after the drawing was checked. This is the last
          result.
        </p>
      )}

      {details && <Traverse details={details} />}

      {details?.reference && (
        <div>
          <h4 className={heading}>Reference coordinate</h4>
          <p className="rounded-lg border border-border bg-muted px-3 py-2 font-mono text-sm">
            Drawing: E {details.reference.easting} · N{" "}
            {details.reference.northing}
            {" → "}
            corner <strong>{details.reference.corner || "?"}</strong> (E{" "}
            {details.reference.cornerEasting} · N{" "}
            {details.reference.cornerNorthing}), {details.reference.residual} m
            apart
          </p>
        </div>
      )}

      {details && details.legs.length > 0 && (
        <div>
          <h4 className={heading}>Legs</h4>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left font-mono text-sm">
              <thead className="bg-muted text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Leg</th>
                  <th className="px-3 py-2 text-center" colSpan={2}>
                    Plan coordinates
                  </th>
                  <th className="px-3 py-2 text-center" colSpan={2}>
                    Written on the drawing
                  </th>
                  <th className="px-3 py-2 text-center">Agrees</th>
                </tr>
              </thead>
              <tbody>
                {details.legs.map((leg, i) => (
                  <tr key={i} className="border-t border-border">
                    <td className="px-3 py-1.5 font-bold">
                      {leg.from} {"→"} {leg.to}
                    </td>
                    <td className="px-3 py-1.5 text-center text-blue-600 dark:text-blue-400">
                      {degrees(leg.bearing)}
                    </td>
                    <td className="px-3 py-1.5 text-center text-blue-600 dark:text-blue-400">
                      {metres(leg.distance)}
                    </td>
                    <td
                      className={`px-3 py-1.5 text-center ${leg.accepted ? "text-emerald-600" : "text-red-600"}`}
                    >
                      {degrees(leg.writtenBearing)}
                    </td>
                    <td
                      className={`px-3 py-1.5 text-center ${leg.accepted ? "text-emerald-600" : "text-red-600"}`}
                    >
                      {metres(leg.writtenDistance)}
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <span
                        role="img"
                        aria-label={leg.accepted ? "Agrees" : "Does not agree"}
                        className={
                          leg.accepted ? "text-emerald-600" : "text-red-600"
                        }
                      >
                        {leg.accepted ? "✓" : "✗"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {details && details.legs.length > 0 && (
        <div>
          <h4 className={heading}>Confidence of each leg</h4>
          <div className="flex flex-wrap gap-2">
            {details.legs.map((leg, i) => (
              <div
                key={i}
                title={`${leg.from} → ${leg.to}: ${leg.confidence}%`}
                className="relative flex h-12 w-8 items-end overflow-hidden rounded-md bg-muted"
              >
                <div
                  className={`w-full ${BAR[confidenceTone(leg.confidence)]}`}
                  style={{ height: `${leg.confidence}%` }}
                />
                <span className="absolute inset-x-0 top-0 text-center text-[10px] font-bold text-foreground/70">
                  {leg.confidence}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {details && (
        <p className="text-sm">
          <span className="font-semibold">Area:</span> coordinates give{" "}
          {details.area.computed} sq m
          {details.area.written === null
            ? "; no area is written on the drawing."
            : `, the drawing says ${details.area.written} sq m (${details.area.matches ? "agrees" : "does not agree"}).`}
        </p>
      )}

      {issues.length > 0 && (
        <div>
          <h4 className={heading}>Issues</h4>
          <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            {issues.map((issue) => (
              <li key={issue} className="break-words">
                {issue}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
