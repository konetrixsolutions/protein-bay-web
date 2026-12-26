"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tooltip, TooltipProvider } from "@/components/ui/tooltip";
import { Mail, MapPin, Phone } from "lucide-react";
import { FaFacebook, FaInstagram, FaWhatsapp } from "react-icons/fa";

const quickLinks = [
  ["Home", "/home"],
  ["Shop", "/categories"],
  ["Categories", "/categories"],
  ["New Arrivals", "/home#new"],
  ["About Us", "/about-us"],
];

const supportTopics = [
  "Shipping & Delivery",
  "Returns & Refunds",
  "Terms & Conditions",
  "Privacy Policy",
  "FAQs",
];

const socials = [
  {
    label: "Instagram",
    Icon: FaInstagram,
    href: process.env.NEXT_PUBLIC_INSTAGRAM_URL,
  },
  {
    label: "Facebook",
    Icon: FaFacebook,
    href: process.env.NEXT_PUBLIC_FACEBOOK_URL,
  },
  {
    label: "WhatsApp",
    Icon: FaWhatsapp,
    href: process.env.NEXT_PUBLIC_WHATSAPP_URL,
  },
];

const socialIcon =
  "grid size-11 place-items-center rounded-full border border-brand-forest/15 text-brand-forest motion-safe:transition-transform motion-safe:duration-200 motion-safe:hover:scale-[1.10]";
const heading =
  "mb-3 flex items-center gap-2 text-sm font-bold tracking-wider text-brand-forest uppercase before:h-0.5 before:w-5 before:bg-brand-gold";
const link =
  "inline-flex min-h-11 items-center text-sm font-medium motion-safe:transition-[transform,color] motion-safe:duration-200 hover:text-brand-forest motion-safe:hover:scale-[1.10] lg:min-h-9";
const contact =
  "flex min-w-0 items-center gap-3 rounded-xl bg-white px-3 py-2.5 shadow-sm motion-safe:transition-[transform,color] motion-safe:duration-200 hover:text-brand-forest motion-safe:hover:scale-[1.10] [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-brand-forest";
const label = "block text-xs font-semibold text-brand-muted";

export default function Footer() {
  const pathname = usePathname();
  if (pathname !== "/home") return null;

  return (
    <footer className="mt-auto border-t border-brand-border bg-brand-cream text-brand-charcoal [overflow-wrap:anywhere] ">
      <div className="shop-wrap grid gap-7 py-8 md:grid-cols-2 md:gap-9 lg:grid-cols-[1.25fr_0.8fr_1fr_1.2fr] lg:gap-6 lg:py-12 xl:gap-12">
        <div>
          <Link
            href="/home"
            className="inline-block"
            aria-label="Protein Bay home"
          >
            <Image
              src="/images/protein-bay-logo.jpeg"
              alt="Protein Bay"
              width={152}
              height={58}
              className="mix-blend-multiply"
            />
          </Link>
          <p className="mt-3 max-w-xs text-sm leading-6">
            Everyday snacks made with natural ingredients, millets and seeds.
          </p>
          <TooltipProvider delayDuration={200}>
            <div className="mt-4 flex gap-3">
              {socials.map(({ label, Icon, href }) =>
                href?.startsWith("https://") ? (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    className={socialIcon}
                  >
                    <Icon size={19} aria-hidden />
                  </a>
                ) : (
                  <Tooltip key={label} label={label + " link unavailable"}>
                    <button
                      type="button"
                      aria-disabled="true"
                      aria-label={label + " (unavailable)"}
                      className={socialIcon}
                    >
                      <Icon size={19} aria-hidden />
                    </button>
                  </Tooltip>
                ),
              )}
            </div>
          </TooltipProvider>
        </div>
        <nav aria-label="Quick links">
          <h2 className={heading}>Quick Links</h2>
          <ul className="grid grid-cols-2 gap-x-3 md:grid-cols-1">
            {quickLinks.map(([title, href]) => (
              <li key={title}>
                <Link href={href} className={link}>
                  {title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <section>
          <h2 className={heading}>Help &amp; Support</h2>
          <ul className="grid gap-2 text-sm leading-6 lg:gap-3">
            {supportTopics.map((topic) => (
              <li key={topic}>{topic}</li>
            ))}
          </ul>
          <Link href="/contact-us" className={link}>
            Contact Support
          </Link>
        </section>
        <section className="min-w-0">
          <h2 className={heading}>Get in Touch</h2>
          <address className="grid gap-2 text-sm font-medium not-italic">
            <a
              href="tel:+919700062503"
              className={contact + " transition-colors "}
            >
              <Phone aria-hidden />
              <span>
                <span className={label}>Mobile</span>+91 9700062503
              </span>
            </a>
            <a
              href="mailto:konetikrishna01@gmail.com"
              className={contact + " transition-colors "}
            >
              <Mail aria-hidden />
              <span className="min-w-0">
                <span className={label}>Email</span>konetikrishna01@gmail.com
              </span>
            </a>
            <div className={contact}>
              <MapPin aria-hidden />
              <span>
                <span className={label}>Location</span>Bengaluru, Karnataka
              </span>
            </div>
          </address>
        </section>
      </div>
      <div
        className={
          pathname === "/home"
            ? "bg-brand-forest pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0"
            : "bg-brand-forest"
        }
      >
        <div className="shop-wrap flex flex-col items-center justify-between gap-1 py-4 text-center text-sm text-white/90 sm:flex-row">
          <p>
            &copy; {new Date().getFullYear()} Protein Bay. All rights reserved.
          </p>
          <p>
            Powered by{" "}
            <a
              href="https://konetrixsolutions.in"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium motion-safe:transition-transform motion-safe:duration-200 motion-safe:hover:scale-[1.10]"
            >
              Konetrix Solutions
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
