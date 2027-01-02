import { z } from "zod";

export const contactSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(1, "Full name is required")
      .min(3, "Full name must be at least 3 characters")
      .max(50, "Full name cannot exceed 50 characters")
      .regex(/^[A-Za-z\s]+$/, "Full name can contain only letters and spaces"),

    email: z
      .string()
      .trim()
      .min(1, "Email is required")
      .email("Please enter a valid email address"),

    phone: z
      .string()
      .trim()
      .min(1, "Phone number is required")
      .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),

    inquiryType: z.string().min(1, "Please select an inquiry type"),

    orderNumber: z.string().trim().optional(),

    message: z
      .string()
      .trim()
      .min(10, "Message must be at least 10 characters")
      .max(500, "Message cannot exceed 500 characters"),
  })
  .superRefine((value, context) => {
    if (value.inquiryType === "Order Support" && !value.orderNumber) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["orderNumber"],
        message: "Order number is required for order support.",
      });
    }
  });

export type ContactFormData = z.infer<typeof contactSchema>;
