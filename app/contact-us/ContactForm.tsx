"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { MdOutlineEmail } from "react-icons/md";
import { LuPhoneCall } from "react-icons/lu";
import { FaRegUser } from "react-icons/fa";
import { FiMessageSquare } from "react-icons/fi";
import { IoChevronDownOutline } from "react-icons/io5";
import { TbCategory } from "react-icons/tb";
import { IoSend } from "react-icons/io5";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { contactSchema, ContactFormData } from "./contact-schema";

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
    formState: { errors, isSubmitting },
  } = useForm<ContactFormData>({
    resolver: zodResolver(contactSchema),
    mode: "onBlur",
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      inquiryType: "",
      message: "",
    },
  });

  const inquiryType = useWatch({ control, name: "inquiryType" });
  const messageLength = useWatch({ control, name: "message" })?.length ?? 0;

  // No delivery endpoint is connected. Keep the draft and never log the form.
  const [unavailable, setUnavailable] = useState(false);
  const onSubmit = () => setUnavailable(true);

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

        <p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">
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
              className={`h-12 rounded-xl border-brand-border bg-brand-cream pl-11 text-sm shadow-none transition-all placeholder:text-brand-muted ${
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
                className={`h-12 rounded-xl border-brand-border bg-brand-cream pl-11 text-sm shadow-none transition-all placeholder:text-brand-muted ${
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
                className={`h-12 rounded-xl border-brand-border bg-brand-cream pl-11 text-sm shadow-none transition-all placeholder:text-brand-muted ${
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

            <select
              id="contact-inquiryType"
              aria-invalid={!!errors.inquiryType}
              {...register("inquiryType")}
              defaultValue=""
              className={`h-12 w-full appearance-none rounded-xl border bg-brand-cream pl-11 pr-12 text-sm outline-none transition-all ${
                errors.inquiryType
                  ? "border-red-400 "
                  : "border-brand-border"
              } ${inquiryType ? "text-brand-charcoal" : "text-brand-muted"}`}
            >
              <option value="" disabled>
                Select inquiry type
              </option>

              {inquiryOptions.map((item) => (
                <option key={item} value={item} className="text-black">
                  {item}
                </option>
              ))}
            </select>

            <IoChevronDownOutline
              size={17}
              className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-brand-muted"
            />
          </div>

          {errors.inquiryType && (
            <p className="mt-1.5 text-xs text-red-500">
              {errors.inquiryType.message}
            </p>
          )}
        </div>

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

              className={`min-h-36 w-full resize-none rounded-xl border bg-brand-cream pb-4 pl-11 pr-4 pt-3 text-sm outline-none transition-all placeholder:text-brand-muted ${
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
            "Sending..."
          ) : (
            <>
              Send Message
              <IoSend size={14} className="ml-1" />
            </>
          )}
        </Button>
        {unavailable && (
          <p role="alert" className="text-sm text-destructive">
            Your message has not been sent. Online messaging is unavailable.
            Please use the contact details on this page.
          </p>
        )}
      </form>
    </div>
  );
};

export default ContactForm;
