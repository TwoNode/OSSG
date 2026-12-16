/** The parcel's shape to scale, north up. A check on the coordinates, not a map. */
import type { Point } from "@/ossg/domain/matching";

export function PlanSketch({
  corners,
  labels,
}: {
  corners: Point[];
  labels?: string[];
}) {
  const east = corners.map((c) => c.easting);
  const north = corners.map((c) => c.northing);
  const minE = Math.min(...east);
  const maxN = Math.max(...north);
  const size = Math.max(Math.max(...east) - minE, maxN - Math.min(...north), 1);
  // Room round the shape for the corner names.
  const scale = 100 / size;
  const points = corners.map((c) => [
    (c.easting - minE) * scale,
    (maxN - c.northing) * scale,
  ]);
  const width = (Math.max(...east) - minE) * scale;
  const height = (maxN - Math.min(...north)) * scale;

  return (
    <svg
      viewBox={`-28 -12 ${width + 56} ${height + 24}`}
      className="max-h-72 w-full text-[#0F6B4F] dark:text-emerald-400"
      role="img"
      aria-label={`Shape of the parcel, ${corners.length} corners`}
    >
      <polygon
        points={points.map((p) => p.join(",")).join(" ")}
        fill="currentColor"
        fillOpacity={0.12}
        stroke="currentColor"
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
      />
      {points.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={1.8} fill="currentColor" />
          <text
            x={x}
            y={y < height / 2 ? y - 4 : y + 8}
            textAnchor="middle"
            className="fill-foreground"
            fontSize={5.5}
          >
            {labels?.[i] ?? i + 1}
          </text>
        </g>
      ))}
    </svg>
  );
}
