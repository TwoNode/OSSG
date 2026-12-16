import { z } from "zod";
import { PROPERTY_TYPES } from "@/ossg/domain/clearance";
import { COORDINATE_SYSTEMS } from "@/ossg/domain/geometry";
import { MAX_APPLICATION_PLANS } from "@/ossg/domain/surfboardClearance";

const id = z.string().trim().min(1).max(64);

const crs = z.enum(
  COORDINATE_SYSTEMS.map((c) => c.code) as ["EPSG:26331", "EPSG:26332"]
);

export const applicationSchema = z
  .object({
    propertyType: z.enum(PROPERTY_TYPES),
    layoutPlanId: id,
    plans: z
      .array(
        z
          .object({
            planId: id,
            crs,
            coordinates: z.string().max(40_000).optional(),
            values: z.record(z.string().max(40), z.string().max(40)).optional(),
            picks: z.record(z.string().max(4), z.string().max(60)).optional(),
          })
          .strict()
      )
      .min(1)
      .max(MAX_APPLICATION_PLANS),
  })
  .strict();

const receiptLink = z.string().trim().url().max(2000);

export const receiptsSchema = z.object({
  lasgReceiptUrl: receiptLink,
  remitaReceiptUrl: receiptLink,
});

export const submitSchema = z
  .object({ application: applicationSchema, receipts: receiptsSchema })
  .strict();

export const answerSchema = z
  .object({
    text: z.string().trim().min(1).max(2000),
    version: z.number().int().min(1),
    /** New coordinates for a plan, by its Surfboard plan id. */
    replacements: z.record(id, z.string().max(40_000)).optional(),
    receipts: receiptsSchema.optional(),
  })
  .strict();

export const versionSchema = z
  .object({
    version: z.number().int().min(1),
    /** For an ambiguous corner: the pillar picked, by application plan id and corner number. */
    picks: z
      .record(id, z.record(z.string().max(4), z.string().max(60)))
      .optional(),
  })
  .strict();

export const querySchema = z
  .object({ version: z.number().int().min(1), text: z.string().max(2000) })
  .strict();

export const closeSchema = z
  .object({ version: z.number().int().min(1), reason: z.string().max(2000) })
  .strict();
