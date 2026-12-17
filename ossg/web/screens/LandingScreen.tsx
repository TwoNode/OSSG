/**
 * The public front page, `/`: what the Office does, its four services, and the way
 * in. No sign-in, no data, nothing to fetch, so it is rendered once and served as is.
 * The look is the sign-in page's (the seal, the Office's greens); the layout is its
 * own. The wording is only what the platform really does (ossg/docs/platform.md).
 */
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ExternalLink,
  FileBadge,
  Landmark,
  QrCode,
  Ruler,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import {
  OSSG_ROLE_LABELS,
  OSSG_SERVICES,
  type OssgRoleName,
} from "@/ossg/domain/roles";
import { surfboardPageUrl } from "@/ossg/host/surfboardClient";

export const metadata: Metadata = {
  title: "OSSG: Office of the State Surveyor-General, Lagos State",
  description:
    "Clearance of Pillars and Plan Number, Certificate of Deposit, Regularization and Revocation, online, from the Office of the State Surveyor-General.",
  // Kept out of search engines with the rest of the site (next.config.mjs).
  robots: { index: false, follow: false },
};

const { colors } = OSSG_CONFIG;

type ServiceId = (typeof OSSG_SERVICES)[number]["id"];

/** The words of each service. The two addresses come from the environment, so this is read when the page is made. */
const copyOf = (): Record<
  ServiceId,
  {
    icon: LucideIcon;
    text: string;
    link?: { href: string | null; label: string };
  }
> => ({
  clearance: {
    icon: Ruler,
    text: "A surveyor applies online. A Charting Officer and a Clearance Officer review the plans on a map, and the official pillar and plan numbers are issued.",
    link: {
      href: surfboardPageUrl("/surfboard/dashboard/clearance"),
      label: "Surveyors: apply online",
    },
  },
  "certificate-of-deposit": {
    icon: FileBadge,
    text: "Handled in the MDA screens, which keep their own sign-in and open in a new tab.",
    link: {
      href: process.env.NEXT_PUBLIC_CERTIFICATE_OF_DEPOSIT_URL || null,
      label: "Open Certificate of Deposit",
    },
  },
  regularization: {
    icon: Landmark,
    text: "The Zonal Officer of the area prepares a plan, the Examination Officer checks it and the Surveyor General signs it. The signed plan carries a QR code that anyone can scan.",
  },
  revocation: {
    icon: Undo2,
    text: "A plan prepared in the Office goes from Revocation Officer 1 to Officer 2 and the Director Cadastral, then to the Surveyor General to sign.",
  },
});

const rolesText = (roles: readonly OssgRoleName[]) =>
  roles.map((r) => OSSG_ROLE_LABELS[r]).join(" · ");

const button =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg px-5 py-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-950";

/** A white button on the green, its words in the Office's green. */
const onGreen = `${button} bg-white hover:bg-emerald-50`;
const greenInk = { color: colors.green };

function Seal({ size }: { size: number }) {
  return (
    <span
      className="inline-flex shrink-0 overflow-hidden rounded-full bg-white shadow-md ring-1 ring-black/5"
      style={{ width: size, height: size }}
    >
      <Image
        src={OSSG_CONFIG.logoPath}
        alt="Seal of the Office of the State Surveyor-General"
        width={size * 2}
        height={size * 2}
        className="h-full w-full object-cover"
        priority={size > 48}
      />
    </span>
  );
}

/** A survey plan: a plot, its four pillars, the bearings between them and a north arrow. */
function PlanDrawing() {
  return (
    <svg
      viewBox="0 0 480 400"
      aria-hidden="true"
      className="h-auto w-full"
      fill="none"
    >
      <defs>
        <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M24 0H0V24" stroke="white" strokeOpacity="0.08" />
        </pattern>
      </defs>
      <rect width="480" height="400" fill="url(#grid)" />
      {/* the neighbours, and the road */}
      <path
        d="M20 120 L120 100 L132 190 L36 214 Z"
        stroke="white"
        strokeOpacity="0.3"
        strokeDasharray="5 6"
      />
      <path
        d="M340 78 L452 96 L440 196 L330 176 Z"
        stroke="white"
        strokeOpacity="0.3"
        strokeDasharray="5 6"
      />
      <path d="M0 338 H480" stroke="white" strokeOpacity="0.35" />
      <path d="M0 372 H480" stroke="white" strokeOpacity="0.35" />
      <path
        d="M0 355 H480"
        stroke="white"
        strokeOpacity="0.25"
        strokeDasharray="14 10"
      />
      <text
        x="24"
        y="333"
        fill="white"
        fillOpacity="0.55"
        fontSize="11"
        letterSpacing="3"
      >
        ROAD
      </text>
      {/* the plot */}
      <path
        d="M158 118 L330 98 L352 256 L178 288 Z"
        fill="white"
        fillOpacity="0.1"
        stroke="white"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* the pillars */}
      {[
        [158, 118, "P1", -34, -10],
        [330, 98, "P2", 14, -10],
        [352, 256, "P3", 14, 22],
        [178, 288, "P4", -34, 24],
      ].map(([x, y, name, dx, dy]) => (
        <g key={String(name)}>
          <rect
            x={Number(x) - 6}
            y={Number(y) - 6}
            width="12"
            height="12"
            fill={colors.green}
            stroke="white"
            strokeWidth="2.5"
            transform={`rotate(45 ${x} ${y})`}
          />
          <text
            x={Number(x) + Number(dx)}
            y={Number(y) + Number(dy)}
            fill="white"
            fontSize="13"
            fontWeight="700"
          >
            {name}
          </text>
        </g>
      ))}
      {/* the bearings and distances */}
      <g fill="white" fillOpacity="0.8" fontSize="10.5">
        <text x="218" y="96" transform="rotate(-6 218 96)">
          N 84° E · 31.2 m
        </text>
        <text x="348" y="188" transform="rotate(82 348 188)">
          S 8° E · 28.6 m
        </text>
        <text x="214" y="302" transform="rotate(-10 214 302)">
          S 80° W · 30.9 m
        </text>
        <text x="132" y="206" transform="rotate(-84 132 206)">
          N 10° W · 29.1 m
        </text>
      </g>
      <text
        x="262"
        y="196"
        textAnchor="middle"
        fill="white"
        fillOpacity="0.85"
        fontSize="13"
        fontWeight="600"
      >
        PLOT
      </text>
      {/* north */}
      <g transform="translate(426 40)">
        <circle r="22" stroke="white" strokeOpacity="0.5" />
        <path d="M0 -16 L7 8 L0 3 L-7 8 Z" fill="white" />
        <text
          y="-26"
          textAnchor="middle"
          fill="white"
          fontSize="11"
          fontWeight="700"
        >
          N
        </text>
      </g>
      {/* the title block */}
      <g transform="translate(24 24)">
        <text fill="white" fontSize="12" fontWeight="700" letterSpacing="2">
          SURVEY PLAN
        </text>
        <text y="16" fill="white" fillOpacity="0.65" fontSize="10.5">
          Lagos State · Scale 1 : 500
        </text>
      </g>
    </svg>
  );
}

export default function LandingScreen() {
  const signIn = OSSG_CONFIG.loginPath;
  const copy = copyOf();
  return (
    <div className="min-h-dvh bg-white text-gray-900">
      {/* The top of the page and the first thing it says. */}
      <div
        className="relative overflow-hidden text-white"
        style={{
          background: `linear-gradient(135deg, ${colors.deep} 0%, ${colors.dark} 45%, ${colors.green} 100%)`,
        }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(rgba(255,255,255,0.13) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
        <header className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <Link href="/" className="flex items-center gap-3">
            <Seal size={44} />
            <span className="leading-tight">
              <span className="block text-sm font-bold sm:text-base">
                {OSSG_CONFIG.officeName}
              </span>
              <span className="block text-xs text-white/70">
                {OSSG_CONFIG.homeState} State
              </span>
            </span>
          </Link>
          <nav aria-label="Page" className="flex items-center gap-2 sm:gap-6">
            <a
              href="#services"
              className="hidden text-sm font-medium text-white/85 hover:text-white sm:inline"
            >
              Services
            </a>
            <a
              href="#verify"
              className="hidden text-sm font-medium text-white/85 hover:text-white sm:inline"
            >
              Check a plan
            </a>
            <Link href={signIn} className={`${onGreen} !py-2`} style={greenInk}>
              Officer sign in
            </Link>
          </nav>
        </header>

        <section className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-10 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:pb-24 lg:pt-16">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-200">
              {OSSG_CONFIG.name} Digital Operations
            </p>
            <h1 className="mt-4 text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.4rem]">
              Survey services for {OSSG_CONFIG.homeState} State, in one place.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/80">
              The Office of the State Surveyor-General handles Clearance,
              Certificates of Deposit, Regularization and Revocation on one
              platform. Officers sign in to work their plans.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href={signIn} className={onGreen} style={greenInk}>
                Officer sign in
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="#services"
                className={`${button} border border-white/40 text-white hover:bg-white/10`}
              >
                See the four services
              </a>
            </div>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-4 shadow-2xl backdrop-blur-sm sm:p-6">
            <PlanDrawing />
          </div>
        </section>
      </div>

      <main>
        <section
          id="services"
          aria-labelledby="services-title"
          className="bg-stone-50 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <h2
              id="services-title"
              className="text-3xl font-bold tracking-tight sm:text-4xl"
            >
              The Office&apos;s four services
            </h2>
            <p className="mt-3 max-w-2xl text-gray-600">
              Each service has its own officers and its own steps. Officers see
              the services their role opens when they sign in.
            </p>
            <ol className="mt-10 grid gap-5 sm:grid-cols-2">
              {OSSG_SERVICES.map((service, index) => {
                const { icon: Icon, text, link } = copy[service.id];
                return (
                  <li
                    key={service.id}
                    className="flex flex-col rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
                  >
                    <div className="flex items-start justify-between">
                      <span
                        className="rounded-xl p-3 text-white"
                        style={{ background: colors.green }}
                      >
                        <Icon className="h-6 w-6" aria-hidden="true" />
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-sm font-semibold tabular-nums text-gray-400"
                      >
                        {String(index + 1).padStart(2, "0")}
                      </span>
                    </div>
                    <h3 className="mt-5 text-xl font-bold tracking-tight">
                      {service.title}
                    </h3>
                    <p className="mt-2 leading-relaxed text-gray-600">{text}</p>
                    <p className="mt-4 border-t border-gray-100 pt-4 text-sm text-gray-500">
                      <span className="font-semibold text-gray-700">
                        Worked by{" "}
                      </span>
                      {service.id === "certificate-of-deposit"
                        ? "any officer of the Office"
                        : rolesText(service.roles)}
                    </p>
                    {link?.href && (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline"
                        style={{ color: colors.green }}
                      >
                        {link.label}
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        <section
          id="verify"
          aria-labelledby="verify-title"
          className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20"
        >
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <span
              className="inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-white"
              style={{ background: colors.green }}
            >
              <QrCode className="h-8 w-8" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="verify-title"
                className="text-2xl font-bold tracking-tight sm:text-3xl"
              >
                Check a signed plan
              </h2>
              <p className="mt-2 max-w-3xl leading-relaxed text-gray-600">
                Every plan the Surveyor General signs carries a QR code. Scan it
                with a phone to see the plan number, the name on the plan, the
                area, the date it was signed and the Surveyor General&apos;s
                name, and compare them with the paper in your hand.
              </p>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="in-title"
          className="px-5 pb-16 sm:px-8 sm:pb-20"
        >
          <div
            className="mx-auto max-w-6xl rounded-3xl px-6 py-12 text-center text-white sm:px-12"
            style={{
              background: `linear-gradient(135deg, ${colors.deep} 0%, ${colors.green} 100%)`,
            }}
          >
            <h2
              id="in-title"
              className="text-3xl font-bold tracking-tight sm:text-4xl"
            >
              Officers, sign in to your services
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-white/80">
              Sign in with the email address the Office registered for you.
              Surveyors apply for Clearance through their own account.
            </p>
            <Link href={signIn} className={`${onGreen} mt-7`} style={greenInk}>
              Officer sign in
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-200">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-3 px-5 py-8 text-sm text-gray-500 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span className="flex items-center gap-3">
            <Seal size={32} />
            {OSSG_CONFIG.officeName}, {OSSG_CONFIG.homeState} State
          </span>
          <Link
            href={signIn}
            className="font-medium text-gray-700 hover:underline"
          >
            Officer sign in
          </Link>
        </div>
      </footer>
    </div>
  );
}
