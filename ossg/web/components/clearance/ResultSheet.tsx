/**
 * The paper a surveyor is handed after a direct Clearance: a plain office sheet,
 * black on white in either theme.
 */
import { PROPERTY_TYPE_LABELS } from "@/ossg/domain/clearance";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import type {
  ResultSheetData,
  ResultSheetPlan,
} from "@/ossg/domain/resultSheet";
import { sqm } from "@/ossg/web/components/clearance/PlanCard";
import { ParcelSnapshot } from "@/ossg/web/components/map/ParcelSnapshot";

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Lagos",
  });

/** Names and their values, one under another. */
function Facts({ rows }: { rows: [string, string | null][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5">
      {rows.map(
        ([label, value]) =>
          value && (
            <div key={label} className="contents">
              <dt className="text-gray-600">{label}</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </div>
          )
      )}
    </dl>
  );
}

function Plan({ plan }: { plan: ResultSheetPlan }) {
  return (
    <section className="mt-5 break-inside-avoid border-t border-black pt-3 print:mt-3 print:pt-2">
      <h2 className="mb-1 break-all text-base font-bold">
        Plan {plan.planNumber ?? plan.position}
      </h2>
      <Facts
        rows={[
          ["Name on the plan", plan.nameOnPlan],
          ["Property type", PROPERTY_TYPE_LABELS[plan.propertyType]],
          ...plan.values.map((v): [string, string] => [v.label, v.value]),
          ["Ward", plan.areaName],
          ["Area", sqm(plan.areaSqm)],
          ["Coordinate system", plan.crs],
        ]}
      />
      <div className="mt-3 print:mt-2">
        <ParcelSnapshot corners={plan.onImagery} labels={plan.pillarLabels} />
      </div>
      <table className="mt-2 w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-black">
            <th className="py-1 font-semibold">Pillar</th>
            <th className="py-1 text-right font-semibold">Easting</th>
            <th className="py-1 text-right font-semibold">Northing</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {plan.corners.map((corner, i) => (
            <tr key={i} className="border-b border-gray-300">
              <td className="py-1 print:py-0.5">{plan.pillarLabels[i]}</td>
              <td className="py-1 text-right print:py-0.5">
                {corner.easting.toFixed(3)}
              </td>
              <td className="py-1 text-right print:py-0.5">
                {corner.northing.toFixed(3)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function ResultSheet({ data }: { data: ResultSheetData }) {
  const totalArea = data.plans.reduce((sum, p) => sum + p.areaSqm, 0);

  return (
    <article className="border border-gray-300 bg-white p-4 text-sm text-black sm:p-8 print:border-0 print:p-0">
      <style>{"@media print { @page { size: A4; margin: 14mm; } }"}</style>

      <header className="flex items-center gap-3 border-b-2 border-black pb-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={OSSG_CONFIG.logoPath} alt="" className="size-14 shrink-0" />
        <div>
          <p className="font-bold">{OSSG_CONFIG.officeName}</p>
          <p>{OSSG_CONFIG.homeState} State</p>
        </div>
      </header>

      <h1 className="mb-2 mt-4 text-lg font-bold print:mt-3">
        Clearance of Pillars and Plan Number
      </h1>
      <Facts
        rows={[
          ["Clearance number", data.number],
          ["Date approved", longDate(data.approvedAt!)],
          ["Surveyor", data.surveyorName],
          ["SURCON number", data.surconNumber],
          ["Company", data.surveyorCompany],
          ["Clearance Officer", data.officerName],
        ]}
      />

      {data.plans.map((plan) => (
        <Plan key={plan.id} plan={plan} />
      ))}

      <footer className="break-inside-avoid">
        {data.plans.length > 1 && (
          <p className="mt-3">
            {data.plans.length} plans, {sqm(totalArea)} in total.
          </p>
        )}
        <div className="mt-10 flex justify-between gap-8 print:mt-8">
          <div className="w-56">
            <div className="border-b border-black" />
            <p className="mt-1">{data.officerName}</p>
            <p className="text-gray-600">Clearance Officer</p>
          </div>
          <div className="w-40">
            <div className="border-b border-black" />
            <p className="mt-1 text-gray-600">Office stamp</p>
          </div>
        </div>
      </footer>
    </article>
  );
}
