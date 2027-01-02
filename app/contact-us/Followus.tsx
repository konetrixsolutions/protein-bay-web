import { FaFacebook, FaInstagram, FaWhatsapp } from "react-icons/fa";

const socialLinks = [
  {
    name: "Facebook",
    Icon: FaFacebook,
    href: "#",
  },
  {
    name: "Instagram",
    Icon: FaInstagram,
    href: "#",
  },
  {
    name: "WhatsApp",
    Icon: FaWhatsapp,
    href: "#",
  },
];

const FollowUs = () => {
  return (
    <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm sm:p-6">
      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-forest">
        Stay Connected
      </p>

      <h2 className="mt-1 text-xl font-bold tracking-tight text-brand-charcoal">Follow Us</h2>

      <p className="mt-1 text-xs leading-5 text-brand-charcoal/70">
        Stay connected with us for new products, updates and offers.
      </p>

      {/* Social Buttons */}

      <div className="mt-5 flex gap-3">
        {socialLinks.map((item) => (
          <a
            key={item.name}
            href={item.href}
            aria-label={item.name}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex h-11 w-11 items-center justify-center rounded-xl border border-brand-border bg-brand-cream transition-all duration-300"
          >
            <item.Icon
              size={19}
              aria-hidden
              className="text-brand-forest transition-transform duration-300 group-hover:scale-110"
            />
          </a>
        ))}
      </div>
    </div>
  );
};

export default FollowUs;
