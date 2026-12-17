/**
 * Every value the Office may change, with its shape and starting value
 * (ossg/docs/platform.md "Settings"). A value saved on the settings screen replaces the
 * starting value here; nothing is changed by redeploying.
 */
import { z } from "zod";
import { findBandProblem, type FeeBand } from "./fees";

const money = z.number().int().min(0).max(1_000_000_000);
const whole = z.number().int().min(1).max(100_000_000);
const percent = z.number().min(0).max(100);

const feeSchedule = z
  .object({
    bands: z
      .array(
        z.object({
          from: whole,
          to: whole,
          clearance: money,
          charting: money,
        })
      )
      .max(500),
    step: z.object({ size: whole, clearance: money, charting: money }),
  })
  .superRefine((value, ctx) => {
    const problem = findBandProblem(value.bands as FeeBand[]);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

const prefix = z
  .string()
  .regex(/^[A-Z]{2,8}$/, "Use 2 to 8 capital letters, no digits");

const pillarNumbering = z
  .object({
    clearance: z.object({ prefix, start: whole }),
    regularization: z.object({ prefix, start: whole }),
  })
  .refine((v) => v.clearance.prefix !== v.regularization.prefix, {
    message: "The two services need different prefixes",
  });

const segment = z
  .object({
    type: z.enum(["STATE", "TEXT", "AREA", "SEQUENCE", "OFFICER"]),
    /** Fixed text, for TEXT. */
    value: z.string().trim().max(40).optional(),
    /** What the officer is asked for, for OFFICER. */
    label: z.string().trim().max(40).optional(),
    enabled: z.boolean(),
  })
  .superRefine((s, ctx) => {
    if (s.enabled && s.type === "TEXT" && !s.value) {
      ctx.addIssue({ code: "custom", message: "Fixed text is empty" });
    }
    if (s.enabled && s.type === "OFFICER" && !s.label) {
      ctx.addIssue({ code: "custom", message: "Name the officer's value" });
    }
  });

const planFormat = z
  .object({
    enabled: z.boolean(),
    start: whole,
    segments: z.array(segment).max(12),
  })
  .refine(
    (f) =>
      !f.enabled ||
      f.segments.filter((s) => s.enabled && s.type === "SEQUENCE").length === 1,
    { message: "A plan number needs exactly one running number" }
  );

const planNumbering = z.object({
  clearancePlot: planFormat,
  clearanceApartment: planFormat,
  regularization: planFormat,
});

const clearanceSegments = (first: string, second: string) =>
  [
    { type: "STATE", enabled: true },
    { type: "TEXT", value: "D/SN", enabled: true },
    { type: "AREA", enabled: true },
    { type: "SEQUENCE", enabled: true },
    { type: "OFFICER", label: first, enabled: true },
    { type: "OFFICER", label: second, enabled: true },
  ] as const;

export const PLACEHOLDER_REVENUE_CODE = "LSG-CL-001";

/** The sample table: the Office's figures replace it. */
const sampleBands: FeeBand[] = Array.from({ length: 10 }, (_, i) => ({
  from: i === 0 ? 1 : i * 1000 + 100,
  to: i * 1000 + 1099,
  clearance: (i + 1) * 100_000,
  charting: (i + 1) * 30_000,
}));

function define<T extends z.ZodType>(entry: {
  label: string;
  schema: T;
  initial: z.infer<T>;
}) {
  return entry;
}

export const OSSG_SETTINGS = {
  "clearance.fees": define({
    label: "Clearance and Charting fees",
    schema: feeSchedule,
    initial: {
      bands: sampleBands,
      step: { size: 1000, clearance: 100_000, charting: 30_000 },
    },
  }),
  "clearance.revenueCode": define({
    label: "Clearance revenue code",
    schema: z.string().trim().min(1).max(60),
    initial: PLACEHOLDER_REVENUE_CODE,
  }),
  "clearance.numberPrefix": define({
    label: "Clearance Number prefix",
    schema: z
      .string()
      .trim()
      .regex(/^[A-Z0-9/-]{1,20}$/, "Capital letters, digits, / and - only"),
    initial: "LS/CL/",
  }),
  "numbering.pillar": define({
    label: "Pillar numbering",
    schema: pillarNumbering,
    initial: {
      clearance: { prefix: "PBSN", start: 1 },
      regularization: { prefix: "PBRG", start: 1 },
    },
  }),
  "numbering.plan": define({
    label: "Plan number formats",
    schema: planNumbering,
    initial: {
      clearancePlot: {
        enabled: true,
        start: 1,
        segments: [...clearanceSegments("Block Number", "Plot Number")],
      },
      clearanceApartment: {
        enabled: true,
        start: 1,
        segments: [...clearanceSegments("Floor Number", "Unit Number")],
      },
      regularization: {
        enabled: true,
        start: 1,
        segments: [
          { type: "STATE", enabled: true },
          { type: "AREA", enabled: true },
          { type: "SEQUENCE", enabled: true },
        ],
      },
    },
  }),
  "matching.tolerance": define({
    label: "Pillar matching tolerance (metres)",
    schema: z.object({
      easting: z.number().min(0).max(5),
      northing: z.number().min(0).max(5),
    }),
    initial: { easting: 0.25, northing: 0.25 },
  }),
  "verification.tolerances": define({
    label: "Record copy verification tolerances",
    schema: z.object({
      anchor: z.number().min(0).max(5),
      bearing: z.number().min(0).max(5),
      distance: z.number().min(0).max(5),
      area: z.number().min(0).max(100),
      pass: percent,
    }),
    // Surfboard\u2019s starting values.
    initial: {
      anchor: 0.05,
      bearing: 0.05,
      distance: 0.05,
      area: 0.01,
      pass: 95,
    },
  }),
  "comments.reusable": define({
    label: "Saved officer comments",
    schema: z.array(z.string().trim().min(1).max(500)).max(100),
    initial: [] as string[],
  }),
  "signing.placement": define({
    label: "QR code and signature position (% of the page)",
    schema: z.object({
      qr: z.object({
        xPct: percent,
        yPct: percent,
        sizePt: z.number().min(30).max(300),
      }),
      signature: z
        .object({ x1: percent, x2: percent, y1: percent, y2: percent })
        .refine((s) => s.x1 < s.x2 && s.y1 < s.y2, {
          message: "The signature box has no size",
        }),
    }),
    initial: {
      qr: { xPct: 9.5, yPct: 24.5, sizePt: 85 },
      signature: { x1: 72, x2: 95, y1: 85, y2: 91 },
    },
  }),
  "signing.requirePassword": define({
    label: "Ask the Surveyor General for their password when signing",
    schema: z.boolean(),
    // Off until the Office turns it on, as extra security.
    initial: false,
  }),
  "verification.baseUrl": define({
    label: "Public verification address",
    schema: z
      .string()
      .url()
      .refine((u) => u.startsWith("https://") && u.endsWith("/"), {
        message: "Use an https address ending in /",
      }),
    initial: "https://lagos.surveyorgeneral.org/verify/",
  }),
  "text.paymentNotice": define({
    label: "Text shown before payment",
    schema: z.object({
      layoutLock: z.string().trim().min(1).max(1000),
      chartingFee: z.string().trim().min(1).max(1000),
    }),
    initial: {
      layoutLock:
        "The selected Layout Plan will be locked once used. Make sure its Title document and CAD file are attached; officers will be able to see them.",
      chartingFee:
        "A charting fee is charged with the clearance fee. No separate charting work may be done.",
    },
  }),
};

export type OssgSettingKey = keyof typeof OSSG_SETTINGS;
export type OssgSettingValue<K extends OssgSettingKey> = z.infer<
  (typeof OSSG_SETTINGS)[K]["schema"]
>;

export const isOssgSettingKey = (key: string): key is OssgSettingKey =>
  Object.prototype.hasOwnProperty.call(OSSG_SETTINGS, key);

/** A setting as the settings screen receives it. */
export type SettingView<K extends OssgSettingKey = OssgSettingKey> = {
  key: K;
  label: string;
  value: OssgSettingValue<K>;
  /** 0 until someone saves it: the starting value is in force. */
  version: number;
  updatedAt: Date | string | null;
  updatedBy: string | null;
};
