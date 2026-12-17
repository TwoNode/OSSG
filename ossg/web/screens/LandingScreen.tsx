/**
 * The public front page, `/`: the Office's four services as four cards around its
 * seal, and nothing else. A card goes straight to its sign-in: the three services
 * that run on this platform to the officers' sign-in page, Certificate of Deposit to
 * the sign-in of the MDA screens, which it still uses (ossg/docs/platform.md). No
 * data, nothing to fetch, so it is rendered once and served as is. The look is the
 * sign-in page's (the seal, the Office's greens).
 */
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  FileBadge,
  Landmark,
  Ruler,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import { OSSG_SERVICES } from "@/ossg/domain/roles";

export const metadata: Metadata = {
  title: "OSSG: Office of the State Surveyor-General, Lagos State",
  description:
    "Clearance of Pillars and Plan Number, Certificate of Deposit, Regularization and Revocation, online, from the Office of the State Surveyor-General.",
  // Kept out of search engines with the rest of the site (next.config.mjs).
  robots: { index: false, follow: false },
};

const { colors } = OSSG_CONFIG;

type ServiceId = (typeof OSSG_SERVICES)[number]["id"];

/**
 * What each card says, where it sits around the seal on a wide screen (two on the
 * left, two on the right), and which side its connecting line leaves from. The class
 * names are written out in full so Tailwind finds them.
 */
const CARDS: Record<
  ServiceId,
  {
    icon: LucideIcon;
    text: string;
    place: string;
    side: "left" | "right";
    delay: string;
  }
> = {
  clearance: {
    icon: Ruler,
    text: "Review plans on the map and issue the official pillar and plan numbers.",
    place: "lg:col-start-1 lg:row-start-1",
    side: "left",
    delay: "0.1s",
  },
  "certificate-of-deposit": {
    icon: FileBadge,
    text: "Handled in its own screens, with their own sign-in.",
    place: "lg:col-start-1 lg:row-start-2",
    side: "left",
    delay: "0.2s",
  },
  regularization: {
    icon: Landmark,
    text: "Prepare, examine and sign Regularization plans.",
    place: "lg:col-start-3 lg:row-start-1",
    side: "right",
    delay: "0.3s",
  },
  revocation: {
    icon: Undo2,
    text: "Prepare and sign Revocation plans.",
    place: "lg:col-start-3 lg:row-start-2",
    side: "right",
    delay: "0.4s",
  },
};

/** Certificate of Deposit has not moved to this platform: its card opens the MDA sign-in. */
const certificateOfDepositUrl = () =>
  process.env.NEXT_PUBLIC_CERTIFICATE_OF_DEPOSIT_URL || null;

/** Only motion, and none of it for someone who asked their device for less. */
const MOTION = `
@keyframes ossg-turn { to { transform: rotate(360deg); } }
@keyframes ossg-turn-back { to { transform: rotate(-360deg); } }
@keyframes ossg-breathe { 0%, 100% { transform: scale(0.94); opacity: 0.55; } 50% { transform: scale(1.06); opacity: 1; } }
@keyframes ossg-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
@keyframes ossg-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
@keyframes ossg-flow-left { to { background-position: -12px 0; } }
@keyframes ossg-flow-right { to { background-position: 12px 0; } }
.ossg-ring-a { animation: ossg-turn 48s linear infinite; }
.ossg-ring-b { animation: ossg-turn-back 70s linear infinite; }
.ossg-glow { animation: ossg-breathe 4.5s ease-in-out infinite; }
.ossg-seal { animation: ossg-float 6s ease-in-out infinite; }
.ossg-card { animation: ossg-rise 0.7s ease-out both; }
.ossg-line-left, .ossg-line-right {
  background-image: repeating-linear-gradient(90deg, rgba(255,255,255,0.6) 0 6px, transparent 6px 12px);
  background-size: 12px 1px;
}
.ossg-line-left { animation: ossg-flow-left 1.4s linear infinite; }
.ossg-line-right { animation: ossg-flow-right 1.4s linear infinite; }
@media (prefers-reduced-motion: reduce) {
  .ossg-ring-a, .ossg-ring-b, .ossg-glow, .ossg-seal, .ossg-card, .ossg-line-left, .ossg-line-right { animation: none; }
}
`;

function Seal() {
  return (
    <span className="ossg-seal inline-flex h-40 w-40 shrink-0 overflow-hidden rounded-full bg-white shadow-2xl ring-4 ring-white/30 sm:h-48 sm:w-48">
      <Image
        src={OSSG_CONFIG.logoPath}
        alt="Seal of the Office of the State Surveyor-General"
        width={384}
        height={384}
        className="h-full w-full object-cover"
        priority
      />
    </span>
  );
}

/** The seal at the centre, with slow rings and a light that breathes behind it. */
function Centre() {
  return (
    <div className="relative mx-auto flex h-72 w-72 items-center justify-center sm:col-span-2 sm:h-96 sm:w-96 lg:col-span-1 lg:col-start-2 lg:row-span-2 lg:row-start-1">
      <span
        aria-hidden="true"
        className="ossg-ring-a absolute inset-0 rounded-full border border-dashed border-white/30"
      >
        <span className="absolute left-1/2 top-0 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_14px_3px_rgba(255,255,255,0.7)]" />
      </span>
      <span
        aria-hidden="true"
        className="ossg-ring-b absolute inset-7 rounded-full border border-white/15 sm:inset-9"
      >
        <span className="absolute bottom-0 left-1/2 h-2 w-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-emerald-200" />
      </span>
      <span
        aria-hidden="true"
        className="ossg-glow absolute inset-12 rounded-full bg-white/15 blur-xl sm:inset-14"
      />
      <Seal />
    </div>
  );
}

const cardClass =
  "ossg-card group relative flex items-center gap-4 lg:self-center rounded-2xl border border-white/20 bg-white/10 p-5 text-left text-white shadow-lg backdrop-blur-sm transition duration-200";
const cardLive =
  " hover:-translate-y-0.5 hover:border-white/50 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-emerald-950";

export default function LandingScreen() {
  const certificateOfDeposit = certificateOfDepositUrl();
  return (
    <main
      className="relative flex min-h-dvh items-center overflow-hidden"
      style={{
        background: `linear-gradient(135deg, ${colors.deep} 0%, ${colors.dark} 45%, ${colors.green} 100%)`,
      }}
    >
      <style>{MOTION}</style>
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.13) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />
      <h1 className="sr-only">
        {OSSG_CONFIG.officeName}, {OSSG_CONFIG.homeState} State
      </h1>
      <div className="relative mx-auto grid w-full max-w-6xl gap-4 px-5 py-10 sm:grid-cols-2 sm:px-8 lg:grid-cols-[1fr_auto_1fr] lg:gap-x-10 lg:gap-y-6">
        <Centre />
        {OSSG_SERVICES.map((service) => {
          const { icon: Icon, text, place, side, delay } = CARDS[service.id];
          const body = (
            <>
              {/* The line from the card toward the seal, on a wide screen only. */}
              <span
                aria-hidden="true"
                className={`ossg-line-${side} absolute top-1/2 hidden h-px w-10 lg:block ${
                  side === "left" ? "left-full" : "right-full"
                }`}
              />
              <span
                className="rounded-xl bg-white p-3"
                style={{ color: colors.green }}
              >
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-bold leading-tight">
                  {service.title}
                </span>
                <span className="mt-1 block text-sm leading-snug text-white/80">
                  {text}
                </span>
              </span>
            </>
          );
          const arrow = (
            <ArrowRight
              className="h-5 w-5 shrink-0 text-white/70 transition group-hover:translate-x-1 group-hover:text-white"
              aria-hidden="true"
            />
          );
          const style = { animationDelay: delay };
          if (service.id === "certificate-of-deposit") {
            return certificateOfDeposit ? (
              <a
                key={service.id}
                href={certificateOfDeposit}
                className={`${cardClass}${cardLive} ${place}`}
                style={style}
              >
                {body}
                {arrow}
              </a>
            ) : (
              <div
                key={service.id}
                className={`${cardClass} opacity-70 ${place}`}
                style={style}
              >
                {body}
              </div>
            );
          }
          return (
            <Link
              key={service.id}
              href={OSSG_CONFIG.loginPath}
              className={`${cardClass}${cardLive} ${place}`}
              style={style}
            >
              {body}
              {arrow}
            </Link>
          );
        })}
      </div>
    </main>
  );
}
