import { z } from "zod";

export const checkoutSchema = z.object({
  customer: z.object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().regex(/^[+0-9 ()-]{8,18}$/),
  }),
  shipping: z.object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().regex(/^[+0-9 ()-]{8,18}$/),
    addressLine1: z.string().trim().min(5).max(200),
    addressLine2: z.string().trim().max(200).optional().default(""),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    postalCode: z.string().trim().regex(/^[0-9]{6}$/),
    country: z.string().trim().min(2).max(60).default("India"),
  }),
  paymentMethod: z.enum(["PREPAID", "COD"]),
  customerNote: z.string().trim().max(1000).optional(),
  items: z.array(z.object({
    productId: z.string().min(1),
    variantId: z.string().min(1),
    quantity: z.number().int().min(1).max(10),
  })).min(1).max(30),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
