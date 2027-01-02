import { z } from "zod";

export const addressFormSchema = z
  .object({
    label: z.enum(["Home", "Work", "Other"]),
    customLabel: z.string().trim().max(40, "Use 40 characters or fewer."),
    recipientName: z
      .string()
      .trim()
      .min(3, "Enter at least 3 characters.")
      .max(60, "Use 60 characters or fewer."),
    recipientMobile: z
      .string()
      .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number."),
    pincode: z.string().regex(/^\d{6}$/, "Enter a valid 6-digit pincode."),
    addressLine1: z
      .string()
      .trim()
      .min(5, "Enter at least 5 characters.")
      .max(150, "Use 150 characters or fewer."),
    addressLine2: z.string().trim().max(150, "Use 150 characters or fewer."),
    landmark: z.string().trim().max(100, "Use 100 characters or fewer."),
    city: z
      .string()
      .trim()
      .min(2, "Enter at least 2 characters.")
      .max(80, "Use 80 characters or fewer."),
    state: z
      .string()
      .trim()
      .min(2, "Enter at least 2 characters.")
      .max(80, "Use 80 characters or fewer."),
    latitude: z.number(),
    longitude: z.number(),
    locationConfirmed: z.boolean(),
    isDefault: z.boolean(),
  })
  .superRefine((value, context) => {
    if (
      value.label === "Other" &&
      (value.customLabel.length < 1 || value.customLabel.length > 40)
    ) {
      context.addIssue({
        code: "custom",
        path: ["customLabel"],
        message: "Enter a label up to 40 characters.",
      });
    }
    if (
      !value.locationConfirmed ||
      value.latitude < -90 ||
      value.latitude > 90 ||
      value.longitude < -180 ||
      value.longitude > 180
    ) {
      context.addIssue({
        code: "custom",
        path: ["locationConfirmed"],
        message: "Choose and confirm a delivery location.",
      });
    }
  });

export type AddressFormValues = z.input<typeof addressFormSchema>;
export type ValidAddressFormValues = z.output<typeof addressFormSchema>;
