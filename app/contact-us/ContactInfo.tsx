import type React from "react";
import { MdOutlineEmail, MdLocationOn } from "react-icons/md";
import { LuPhoneCall } from "react-icons/lu";

const contactItems: Array<{
  label: string;
  value: React.ReactNode;
  href?: string;
  icon: typeof MdOutlineEmail;
}> = [
  {
    label: "Email",
    value: "helloproteinbay@gmail.com",
    href: "mailto:helloproteinbay@gmail.com",
    icon: MdOutlineEmail,
  },
  {
    label: "Phone",
    value: "+91 9700062503",
    href: "tel:+919700062503",
    icon: LuPhoneCall,
  },
  {
    label: "Address",
    value: (
      <>
        Protein Bay Headquarters
        <br />
        Bangalore, Karnataka, India - 560037
      </>
    ),
    icon: MdLocationOn,
  },
];

const ContactInfo = () => {
  return (
    <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm sm:p-6">
      {/* Header */}

      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-forest">
          Contact
        </p>

        <h2 className="mt-1 text-xl font-bold tracking-tight text-brand-charcoal">Get in Touch</h2>

        <p className="mt-1 text-xs leading-5 text-brand-charcoal/70">
          We&apos;re here to help with any questions you may have.
        </p>
      </div>

      {/* Contact Items */}

      <div className="mt-5 space-y-2">
        {contactItems.map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.label}
              className="group flex items-start gap-3 rounded-xl p-3 transition-all duration-200"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-brand-forest transition-all duration-200">
                <Icon size={18} />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-charcoal/70">
                  {item.label}
                </p>

                {item.href ? (
                  <a
                    href={item.href}
                    className="mt-1 block text-sm font-medium leading-5 text-brand-charcoal hover:text-brand-forest"
                  >
                    {item.value}
                  </a>
                ) : (
                  <p className="mt-1 text-sm font-medium leading-5 text-brand-charcoal">
                    {item.value}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ContactInfo;
