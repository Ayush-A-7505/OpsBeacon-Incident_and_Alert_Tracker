import { z } from "zod";
import { ENVIRONMENTS, SEVERITIES, STATUSES } from "../constants/incident.js";

const tagsSchema = z
  .array(z.string().trim().min(1).max(32))
  .max(8, "A maximum of 8 tags is allowed.")
  .optional()
  .default([]);

export const createIncidentSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters.").max(140),
  description: z
    .string()
    .trim()
    .min(5, "Description must be at least 5 characters.")
    .max(2000),
  service: z.string().trim().min(2, "Service name is required.").max(80),
  environment: z.enum(ENVIRONMENTS).optional().default("production"),
  severity: z.enum(SEVERITIES, {
    errorMap: () => ({ message: "Severity must be critical, high, medium, or low." }),
  }),
  reporter: z.string().trim().max(80).optional().default("Manual User"),
  assignee: z.string().trim().max(80).optional().default(""),
  alertKey: z.string().trim().max(120).optional().default(""),
  tags: tagsSchema,
});

export const webhookAlertSchema = createIncidentSchema.extend({
  reporter: z.string().trim().max(80).optional().default("monitoring-webhook"),
});

export const updateIncidentSchema = z
  .object({
    title: z.string().trim().min(3).max(140).optional(),
    description: z.string().trim().min(5).max(2000).optional(),
    service: z.string().trim().min(2).max(80).optional(),
    environment: z.enum(ENVIRONMENTS).optional(),
    severity: z.enum(SEVERITIES).optional(),
    assignee: z.string().trim().max(80).optional(),
    tags: z.array(z.string().trim().min(1).max(32)).max(8).optional(),
    actor: z.string().trim().max(80).optional().default("Operator"),
  })
  .refine((data) => {
    const keys = Object.keys(data).filter((k) => k !== "actor");
    return keys.length > 0;
  }, "Provide at least one field to update.");

export const statusTransitionSchema = z
  .object({
    status: z.enum(STATUSES),
    actor: z.string().trim().max(80).optional().default("Operator"),
    assignee: z.string().trim().max(80).optional(),
    note: z.string().trim().max(1000).optional().default(""),
    rootCause: z.string().trim().max(1000).optional().default(""),
    resolutionSummary: z.string().trim().max(1500).optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.status === "resolved") {
      if (data.rootCause.trim().length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["rootCause"],
          message: "Root cause must be at least 5 characters when resolving.",
        });
      }
      if (data.resolutionSummary.trim().length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["resolutionSummary"],
          message: "Resolution summary must be at least 5 characters when resolving.",
        });
      }
    }
  });

export const commentSchema = z.object({
  actor: z.string().trim().min(1, "Name is required.").max(80).optional().default("Operator"),
  message: z
    .string()
    .trim()
    .min(2, "Note cannot be empty.")
    .max(1000, "Note must be under 1000 characters."),
});

export const listQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["open", "acknowledged", "resolved", "active"]).optional(),
  severity: z.enum(SEVERITIES).optional(),
  service: z.string().trim().max(80).optional(),
  environment: z.enum(ENVIRONMENTS).optional(),
  sla: z.enum(["breached"]).optional(),
  sort: z
    .enum(["newest", "oldest", "severity", "occurrences", "lastSeen"])
    .optional()
    .default("newest"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});
