import { useLanguage } from "../context/LanguageContext";

const Accessibility = () => {
  const { t } = useLanguage();
  return (
    <div className="gov-panel p-6 sm:p-8 max-w-4xl w-full fade-in">
      <h1 className="text-3xl font-bold font-heading text-[#112e51] mb-6">{t("Accessibility Statement")}</h1>
      <div className="space-y-4 text-[#565c65]">
        <p>{t("We are committed to ensuring digital accessibility for people with disabilities. We are continually improving the user experience for everyone, and applying the relevant accessibility standards.")}</p>
        <p><strong>{t("Conformance Status")}</strong><br/>{t("The Web Content Accessibility Guidelines (WCAG) defines requirements for designers and developers to improve accessibility for people with disabilities. It defines three levels of conformance: Level A, Level AA, and Level AAA. This portal is partially conformant with WCAG 2.1 level AA.")}</p>
        <p><strong>{t("Feedback")}</strong><br/>{t("We welcome your feedback on the accessibility of the Voting System. Please let us know if you encounter accessibility barriers by contacting our support team.")}</p>
      </div>
    </div>
  );
};

export default Accessibility;
