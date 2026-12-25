import Image from "next/image";

const socialLinks = [
  {
    name: "Facebook",
    image: "/images/fb.png",
    href: "#",
  },
  {
    name: "Instagram",
    image: "/images/instagram.png",
    href: "#",
  },
  {
    name: "WhatsApp",
    image: "/images/whatsapp.png",
    href: "#",
  },
];

const FollowUs = () => {
  return (
    <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm sm:p-6">
      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-forest">
        Stay Connected
      </p>

      <h2 className="mt-1 text-xl font-bold tracking-tight text-brand-charcoal">
        Follow Us
      </h2>

      <p className="mt-1 text-xs leading-5 text-muted-foreground">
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
            <Image
              src={item.image}
              alt={item.name}
              width={24}
              height={24}
              className="object-contain transition-transform duration-300"
            />
          </a>
        ))}
      </div>
    </div>
  );
};

export default FollowUs;
