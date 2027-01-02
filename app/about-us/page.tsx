import FeatureStrip from "./FeatureStrip";
import JourneyTimeline from "./JourneyTimeline";
import StorySection from "./StorySection";
import WhyChooseUs from "./WhyChooseUs";

const AboutUs = () => {
  return (
    <main className="shop-page">
      <div className="shop-wrap">
        <StorySection />
        <WhyChooseUs />
        <JourneyTimeline />
        <FeatureStrip />
      </div>
    </main>
  );
};

export default AboutUs;
