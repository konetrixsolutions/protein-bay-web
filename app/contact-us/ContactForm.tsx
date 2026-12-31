"use client";

import { useState } from "react";
import axios from "axios";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { MdOutlineEmail } from "react-icons/md";
import { LuPhoneCall } from "react-icons/lu";
import { FaRegUser } from "react-icons/fa";
import { FiMessageSquare, FiHash } from "react-icons/fi";
import { TbCategory } from "react-icons/tb";
import { IoSend } from "react-icons/io5";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { contactSchema, ContactFormData } from "./contact-schema";
import { toast } from "react-toastify";

const inquiryOptions = [
  "General Inquiry",
  "Order Support",
  "Product Information",
  "Bulk Orders",
  "Partnership",
  "Feedback",
];

const ContactForm = () => {
  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormData>({
    resolver: zodResolver(contactSchema),
    mode: "onBlur",
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      inquiryType: "",
      orderNumber: "",
      message: "",
    },
  });

  const messageLength = useWatch({ control, name: "message" })?.length ?? 0;
  const inquiryType = useWatch({ control, name: "inquiryType" });

  const [submissionMessage, setSubmissionMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const onSubmit = async (data: ContactFormData) => {
    setSubmissionMessage(null);

    try {
      const orderNumber = data.inquiryType === "Order Support" ? data.orderNumber?.trim() : undefined;
      if (orderNumber) {
        await axios.get(`${process.env.NEXT_PUBLIC_API_URL}/orders/search`, { params: { orderNumber }, withCredentials: true });
      }
      const response = await axios.post(
        `${process.env.NEXT_PUBLIC_API_URL}/contact`,
        {
          name: data.fullName.trim(),
          email: data.email.trim(),
          subject: data.inquiryType.trim(),
          message: data.message.trim(),
          phone: data.phone.trim(),
          orderNumber,
        },
        { withCredentials: true },
      );

      if (!response.data?.success) {
        throw new Error("The enquiry could not be submitted.");
      }

      reset();
      setSubmissionMessage(null);
      toast.success("Your enquiry has been submitted successfully. We'll get back to you soon!");
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 400) {
        const validationErrors = error.response.data?.errors;
        if (Array.isArray(validationErrors)) {
          const fieldMap: Record<string, keyof ContactFormData> = {
            name: "fullName",
            subject: "inquiryType",
            email: "email",
            message: "message",
          };
          for (const issue of validationErrors) {
            const field = fieldMap[String(issue?.field)];
            if (field) setError(field, { type: "server", message: String(issue?.message ?? "Invalid value") });
          }
        }
        toast.error("Please correct the highlighted fields and try again.");
      } else if (axios.isAxiosError(error) && !error.response) {
        toast.error("Unable to submit your enquiry. Please check your connection and try again.");
      } else {
        toast.error(axios.isAxiosError(error) ? error.response?.data?.message ?? "Something went wrong. Please try again later." : "Something went wrong. Please try again later.");
      }
    }
  };

  return (
    <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm sm:p-7">
      {/* HEADER */}

      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-forest">
          Get Support
        </p>

        <h2 className="mt-1 text-2xl font-bold tracking-tight text-brand-charcoal">
          Send us a Message
        </h2>

        <p className="mt-2 max-w-lg text-sm leading-6 text-brand-charcoal/75">
          Fill out the form below and our team will get back to you within 24
          hours.
        </p>
      </div>

      {/* FORM */}

      <form onSubmit={handleSubmit(onSubmit)} className="mt-7 space-y-5">
        {/* NAME */}

        <div>
          <label
            htmlFor="contact-fullName"
            className="mb-2 block text-sm font-semibold text-brand-charcoal"
          >
            Full Name <span className="text-red-500">*</span>
          </label>

          <div className="relative">
            <FaRegUser
              size={15}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-brand-muted"
            />

            <Input
              id="contact-fullName"
              aria-invalid={!!errors.fullName}
              {...register("fullName")}
              placeholder="Enter your full name"
              className={`h-12 rounded-xl border-brand-border bg-brand-cream pl-11 text-sm shadow-none transition-all placeholder:text-brand-charcoal/60 ${
                errors.fullName
                  ? "border-red-400 "
                  : ""
              }`}
            />
          </div>

          {errors.fullName && (
            <p className="mt-1.5 text-xs text-red-500">
              {errors.fullName.message}
            </p>
          )}
        </div>

        {/* EMAIL + PHONE */}

        <div className="grid gap-5 md:grid-cols-2">
          {/* Email */}

          <div>
            <label
              htmlFor="contact-email"
              className="mb-2 block text-sm font-semibold text-brand-charcoal"
            >
              Email <span className="text-red-500">*</span>
            </label>

            <div className="relative">
              <MdOutlineEmail
                size={18}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-brand-muted"
              />

              <Input
                id="contact-email"
                aria-invalid={!!errors.email}
                {...register("email")}
                type="email"
                placeholder="Enter your email"
                className={`h-12 rounded-xl border-brand-border bg-brand-cream pl-11 text-sm shadow-none transition-all placeholder:text-brand-charcoal/60 ${
                  errors.email
                    ? "border-red-400 "
                    : ""
                }`}
              />
            </div>

            {errors.email && (
              <p className="mt-1.5 text-xs text-red-500">
                {errors.email.message}
              </p>
            )}
          </div>

          {/* Phone */}

          <div>
            <label
              htmlFor="contact-phone"
              className="mb-2 block text-sm font-semibold text-brand-charcoal"
            >
              Mobile Number <span className="text-red-500">*</span>
            </label>

            <div className="relative">
              <LuPhoneCall
                size={16}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-brand-muted"
              />

              <Input
                id="contact-phone"
                aria-invalid={!!errors.phone}
                {...register("phone")}
                placeholder="Enter your phone number"
                className={`h-12 rounded-xl border-brand-border bg-brand-cream pl-11 text-sm shadow-none transition-all placeholder:text-brand-charcoal/60 ${
                  errors.phone
                    ? "border-red-400 "
                    : ""
                }`}
              />
            </div>

            {errors.phone && (
              <p className="mt-1.5 text-xs text-red-500">
                {errors.phone.message}
              </p>
            )}
          </div>
        </div>

        {/* INQUIRY TYPE */}

        <div>
          <label
            htmlFor="contact-inquiryType"
            className="mb-2 block text-sm font-semibold text-brand-charcoal"
          >
            Inquiry Type <span className="text-red-500">*</span>
          </label>

          <div className="relative">
            <TbCategory
              size={18}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-brand-muted"
            />

            <Controller
              name="inquiryType"
              control={control}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id="contact-inquiryType"
                    aria-invalid={!!errors.inquiryType}
                    className={`h-12 w-full rounded-xl border-brand-border bg-brand-cream pl-11 text-sm text-brand-charcoal shadow-none data-[size=default]:h-12 focus:border-brand-forest focus:ring-2 focus:ring-brand-forest/20 ${errors.inquiryType ? "border-red-400" : ""}`}
                  >
                    <SelectValue placeholder="Select inquiry type" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    align="start"
                    sideOffset={4}
                    className="w-[var(--radix-select-trigger-width)] border-brand-border bg-white p-1 text-brand-charcoal shadow-lg"
                  >
                    {inquiryOptions.map((item) => (
                      <SelectItem
                        key={item}
                        value={item}
                        className="group min-h-11 rounded-lg px-3 py-2 text-sm font-normal transition-colors duration-200 data-[highlighted]:bg-brand-cream data-[highlighted]:text-brand-forest data-[state=checked]:text-brand-forest"
                      >
                        <span className="inline-block motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-data-[highlighted]:scale-[1.05]">
                          {item}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          {errors.inquiryType && (
            <p className="mt-1.5 text-xs text-red-500">
              {errors.inquiryType.message}
            </p>
          )}
        </div>

        {inquiryType === "Order Support" && (
          <div>
            <label htmlFor="contact-orderNumber" className="mb-2 block text-sm font-semibold text-brand-charcoal">
              Order Number <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <FiHash size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-brand-muted" />
              <Input id="contact-orderNumber" aria-invalid={!!errors.orderNumber} {...register("orderNumber")} placeholder="Enter your order number" className={`h-12 rounded-xl border-brand-border bg-brand-cream pl-11 text-sm shadow-none placeholder:text-brand-charcoal/60 ${errors.orderNumber ? "border-red-400" : ""}`} />
            </div>
            {errors.orderNumber && <p className="mt-1.5 text-xs text-red-500">{errors.orderNumber.message}</p>}
          </div>
        )}

        {/* MESSAGE */}

        <div>
          <div className="mb-2 flex items-center justify-between">
            <label
              htmlFor="contact-message"
              className="text-sm font-semibold text-brand-charcoal"
            >
              Message <span className="text-red-500">*</span>
            </label>

            <span className="text-[11px] text-brand-muted">
              {messageLength}/500
            </span>
          </div>

          <div className="relative">
            <FiMessageSquare
              size={16}
              className="pointer-events-none absolute left-4 top-4 text-brand-muted"
            />

            <textarea
              id="contact-message"
              aria-invalid={!!errors.message}
              {...register("message")}
              maxLength={500}
              placeholder="Tell us how we can help you..."

              className={`min-h-36 w-full resize-none rounded-xl border bg-brand-cream pb-4 pl-11 pr-4 pt-3 text-sm outline-none transition-all placeholder:text-brand-charcoal/60 ${
                errors.message
                  ? "border-red-400 "
                  : "border-brand-border"
              }`}
            />
          </div>

          {errors.message && (
            <p className="mt-1.5 text-xs text-red-500">
              {errors.message.message}
            </p>
          )}
        </div>

        {/* SUBMIT */}

        <Button
          type="submit"
          disabled={isSubmitting}
          variant="gold"
          className="h-12 w-full rounded-xl font-semibold"
        >
          {isSubmitting ? (
            "Submitting..."
          ) : (
            <>
              Send Message
              <IoSend size={14} className="ml-1" />
            </>
          )}
        </Button>
        {submissionMessage && (
          <p
            role={submissionMessage.type === "error" ? "alert" : "status"}
            className={`text-sm ${submissionMessage.type === "success" ? "text-brand-forest" : "text-destructive"}`}
          >
            {submissionMessage.text}
          </p>
        )}
      </form>
    </div>
  );
};

export default ContactForm;
