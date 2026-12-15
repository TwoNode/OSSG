import { z } from "zod";
import {
  CLEARANCE_FILE_KINDS,
  PROPERTY_TYPES,
  SURCON_PATTERN,
} from "@/ossg/domain/clearance";
import { coordinateFields } from "./caseSchemas";

export const surconNumber = z
  .string()
  .trim()
  .regex(SURCON_PATTERN, "Enter a SURCON number");

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);

export const surveyorSchema = z
  .object({
    surconNumber,
    surveyorName: optional(200),
    surveyorEmail: optional(200),
    surveyorCompany: optional(200),
    surveyorPhone: optional(40),
  })
  .strict();

const planFields = {
  ...coordinateFields,
  propertyType: z.enum(PROPERTY_TYPES),
  values: z.record(z.string().max(40), z.string().max(40)).optional(),
};

export const planSchema = z.object(planFields).strict();

export const fileSchema = {
  kind: z.enum(CLEARANCE_FILE_KINDS),
  planId: z.string().uuid().optional(),
  fileName: z.string().min(1).max(200),
};
