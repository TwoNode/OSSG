"use client";

import { Card } from "@/ossg/host/web/ui";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, FileBadge, Landmark, Ruler, Undo2 } from "lucide-react";
import { useMe } from "@/ossg/web/session";
import { mayClearDirectly } from "@/ossg/domain/clearance";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import { OSSG_ROLE_LABELS, OSSG_SERVICES } from "@/ossg/domain/roles";

const ICONS = {
  clearance: Ruler,
  "certificate-of-deposit": FileBadge,
  regularization: Landmark,
  revocation: Undo2,
};

const greetingFor = (hour: number) =>
  hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

export default function HomeScreen() {
  const me = useMe();
  const [greeting, setGreeting] = useState("Welcome");
  // The officer's own clock, known only in the browser.
  useEffect(() => setGreeting(greetingFor(new Date().getHours())), []);

  const services = OSSG_SERVICES.filter((s) =>
    s.roles.some((r) => me.roles.includes(r))
  );

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">
        {greeting}, {me.firstName}
      </h1>
      <p className="mt-1 text-muted-foreground">
        What would you like to work on today?
      </p>

      {services.length === 0 ? (
        <Card className="mt-6 p-5 text-sm text-muted-foreground">
          You have no service role yet.
          {me.isSuperAdmin && (
            <>
              {" "}
              Manage officers, areas and settings from the{" "}
              <Link href="/ossg/admin/officers" className="underline">
                Administration
              </Link>{" "}
              menu.
            </>
          )}
        </Card>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {services.map((service) => {
            const Icon = ICONS[service.id];
            const href =
              service.id === "certificate-of-deposit"
                ? OSSG_CONFIG.certificateOfDepositPath
                : service.id === "regularization"
                  ? "/ossg/regularization"
                  : service.id === "revocation"
                    ? "/ossg/revocation"
                    : service.id === "clearance"
                      ? mayClearDirectly(me)
                        ? "/ossg/clearance"
                        : "/ossg/surfboard-clearance"
                      : null;
            const card = (
              <Card
                className={`flex h-full items-start gap-4 p-5 ${href ? "transition-shadow hover:shadow-md" : ""}`}
              >
                <span className="rounded-lg bg-emerald-50 p-2.5 text-[#0F6B4F] dark:bg-emerald-950 dark:text-emerald-300">
                  <Icon className="h-6 w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{service.title}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {service.id === "certificate-of-deposit"
                      ? "Opens the existing Certificate of Deposit screens."
                      : !href
                        ? "Not built yet."
                        : service.id === "clearance"
                          ? mayClearDirectly(me)
                            ? "Prepare and approve a Clearance directly, or review surveyors' applications."
                            : "Review the applications surveyors send through Surfboard."
                          : service.id === "revocation"
                            ? "Plans from Revocation Officer 1 to signature."
                            : "Plans from the Zonal Officer to signature."}
                  </span>
                </span>
                {href && <ArrowRight className="h-5 w-5 shrink-0" />}
              </Card>
            );
            return (
              <li key={service.id}>
                {href ? <Link href={href}>{card}</Link> : card}
              </li>
            );
          })}
        </ul>
      )}

      {me.areas.length > 0 && (
        <div className="mt-8">
          <h2 className="text-sm font-semibold">Your areas</h2>
          <ul className="mt-2 flex flex-wrap gap-2 text-sm">
            {me.areas.map(({ role, area }) => (
              <li
                key={`${role}-${area.id}`}
                className="rounded-md border px-2 py-1 border-border"
              >
                {area.name}{" "}
                <span className="text-muted-foreground">
                  · {OSSG_ROLE_LABELS[role]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
