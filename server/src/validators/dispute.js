import { z } from "zod";

export const createDisputeSchema = z.object({
  orderId: z.string().uuid(),
  disputeType: z.string().min(2),
  description: z.string().min(5).max(2000),
  attachmentUrl: z.string().url().optional(),
  aiQuestions: z.array(z.object({
    question: z.string(),
    answer: z.string(),
  })).optional(),
  affectedItems: z.array(z.string().max(200)).max(50).optional(),
  evidence: z.array(z.object({
    url: z.string().max(500),
    kind: z.enum(["image", "video"]).optional(),
    mimeType: z.string().max(100).optional(),
  })).max(8).optional(),
});

export const sellerResolveDisputeSchema = z.object({
  action: z.enum(["resolve_refund", "resolve_replacement", "escalate"]),
  refundAmount: z.number().nonnegative().optional(),
  resolutionSummary: z.string().min(3).max(1000),
});

export const disputeMessageSchema = z.object({
  message: z.string().min(1).max(2000),
  attachmentUrl: z.string().url().optional(),
});

export const resolveDisputeSchema = z.object({
  status: z.enum([
    "under_review",
    "resolved_for_user",
    "resolved_for_store",
    "rejected",
  ]),
  refundAmount: z.number().nonnegative().optional(),
  resolutionSummary: z.string().min(5).max(1000),
  adminNotes: z.string().max(1000).optional(),
});
