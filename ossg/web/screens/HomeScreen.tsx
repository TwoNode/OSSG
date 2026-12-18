"use client";

import { Card } from "@/ossg/host/web/ui";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ExternalLink,
  FileBadge,
  Landmark,
  Ruler,
  Undo2,
} from "lucide-react";
import { useMe } from "@/ossg/web/session";
import { useWaiting } from "@/ossg/web/waiting";
import { badgeText } from "@/ossg/domain/waiting";
import { mayClearDirectly } from "@/ossg/domain/clearance";
import { OSSG_ROLE_LABELS, OSSG_SERVICES } from "@/ossg/domain/roles";

const ICONS = {
  clearance: Ruler,
  "certificate-of-deposit": FileBadge,
  regularization: Landmark,
  revocation: Undo2,
};

/**
 * Certificate of Deposit stays on Surfboard's MDA screens, a different site: its
 * address is set for each deployment (`.env.example`). Without it the card says
 * so instead of linking to nothing.
 */
const CERTIFICATE_OF_DEPOSIT_URL =
  process.env.NEXT_PUBLIC_CERTIFICATE_OF_DEPOSIT_URL || null;

const greetingFor = (hour: number) =>
  hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

export default function HomeScreen() {
  const me = useMe();
  const waiting = useWaiting();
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
            const badge = badgeText(
              service.id === "regularization"
                ? waiting?.regularization
                : service.id === "revocation"
                  ? waiting?.revocation
                  : service.id === "clearance"
                    ? waiting?.clearanceApplications
                    : undefined
            );
            const href =
              service.id === "certificate-of-deposit"
                ? CERTIFICATE_OF_DEPOSIT_URL
                : service.id === "regularization"
                  ? "/ossg/regularization"
                  : service.id === "revocation"
                    ? "/ossg/revocation"
                    : service.id === "clearance"
                      ? mayClearDirectly(me)
                        ? "/ossg/clearance"
                        : "/ossg/clearance-applications"
                      : null;
            const card = (
              <Card
                className={`flex h-full items-start gap-4 p-5 ${href ? "transition-shadow hover:shadow-md" : ""}`}
              >
                <span className="relative rounded-lg bg-emerald-50 p-2.5 text-[#0F6B4F] dark:bg-emerald-950 dark:text-emerald-300">
                  <Icon className="h-6 w-6" />
                  {badge && (
                    <span
                      className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F59E0B] px-1.5 text-[10.5px] font-bold text-[#3D2600]"
                      aria-label={`${badge} waiting for you`}
                      title={`${badge} waiting for you`}
                    >
                      {badge}
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{service.title}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {service.id === "certificate-of-deposit"
                      ? href
                        ? "Opens the Certificate of Deposit screens in a new tab."
                        : "The address of the Certificate of Deposit screens is not set up yet."
                      : !href
                        ? "Not built yet."
                        : service.id === "clearance"
                          ? mayClearDirectly(me)
                            ? "Prepare and approve a Clearance directly, or review surveyors' applications."
                            : "Review the applications surveyors send."
                          : service.id === "revocation"
                            ? "Plans from Revocation Officer 1 to signature."
                            : "Plans from the Zonal Officer to signature."}
                  </span>
                </span>
                {href &&
                  (service.id === "certificate-of-deposit" ? (
                    <ExternalLink className="h-5 w-5 shrink-0" />
                  ) : (
                    <ArrowRight className="h-5 w-5 shrink-0" />
                  ))}
              </Card>
            );
            return (
              <li key={service.id}>
                {!href ? (
                  card
                ) : service.id === "certificate-of-deposit" ? (
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {card}
                  </a>
                ) : (
                  <Link href={href}>{card}</Link>
                )}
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
