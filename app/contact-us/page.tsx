import BusinessHours from "./BussinessHours";
import ContactForm from "./ContactForm";
import ContactInfo from "./ContactInfo";
import FollowUs from "./Followus";

const ContactUs = () => {
  return (
    <main className="shop-page">
      <div className="shop-wrap">
        <div className="max-w-2xl">
          <p className="shop-kicker">Contact Us</p>

          <h1 className="mt-2 shop-title">How can we help?</h1>

          <p className="mt-3 max-w-xl text-sm leading-6 text-brand-charcoal/75 sm:text-base">
            Have a question about an order, product, or anything else? Reach out
            to us and our team will be happy to help.
          </p>
        </div>

        {/* CONTENT */}

        <section className="mt-8 grid gap-6 lg:grid-cols-5 lg:gap-8">
          {/* LEFT */}

          <div className="min-w-0 space-y-5 lg:col-span-2">
            <ContactInfo />
            <BusinessHours />
            <FollowUs />
          </div>

          {/* RIGHT */}

          <div className="min-w-0 lg:col-span-3">
            <ContactForm />
          </div>
        </section>
      </div>
    </main>
  );
};

export default ContactUs;
