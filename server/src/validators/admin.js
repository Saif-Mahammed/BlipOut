import { z } from "zod";

const numericRule = z.number().nonnegative();

export const updateFeatureFlagsSchema = z.object({
  changes: z.array(
    z.object({
      key: z.string().min(1),
      isEnabled: z.boolean(),
      description: z.string().optional(),
    })
  ),
});

export const updateAppSettingsSchema = z.object({
  changes: z.array(
    z.object({
      key: z.string().min(1),
      value: z.string().nullable().optional(),
      valueJson: z.record(z.any()).nullable().optional(),
      description: z.string().optional(),
    })
  ),
});

export const updateFeeConfigurationsSchema = z.object({
  changes: z.array(
    z.object({
      code: z.string().min(1),
      feeType: z.enum(["fixed", "percentage", "slab"]),
      amount: numericRule.nullable().optional(),
      percentage: numericRule.max(100).nullable().optional(),
      taxApplicable: z.boolean(),
      taxRate: numericRule.max(100).nullable().optional(),
      isActive: z.boolean(),
      metadataJson: z.record(z.any()).optional(),
    })
  ),
});

export const updateTaxConfigurationsSchema = z.object({
  changes: z.array(
    z.object({
      code: z.string().min(1),
      isEnabled: z.boolean(),
      rate: numericRule.max(100),
      metadataJson: z.record(z.any()).optional(),
    })
  ),
});

export const updateStoreVisibilitySchema = z.object({
  visibilityActive: z.boolean(),
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
});

export const createLocalitySchema = z.object({
  name: z.string().min(2),
  city: z.string().min(2),
  state: z.string().min(2),
  pincode: z.string().min(4),
  isActive: z.boolean().default(true),
});
