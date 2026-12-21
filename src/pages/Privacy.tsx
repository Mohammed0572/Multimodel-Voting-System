import { useLanguage } from "../context/LanguageContext";

const Privacy = () => {
  const { t } = useLanguage();
  return (
    <div className="gov-panel p-6 sm:p-8 max-w-4xl w-full fade-in">
      <h1 className="text-3xl font-bold font-heading text-[#112e51] mb-6">{t("Privacy Policy")}</h1>
      <div className="space-y-4 text-[#565c65]">
        <p><strong>{t("1. Data Collection")}</strong><br/>{t("We collect standard citizen identification details and facial biometric data strictly for the purpose of voter authentication.")}</p>
        <p><strong>{t("2. Biometric Data Handling")}</strong><br/>{t("The server stores numerical face templates for login verification. It does not retain the original registration images.")}</p>
        <p><strong>{t("3. Ballot privacy")}</strong><br/>{t("The blockchain shows the chosen candidate. The server keeps a link between voter IDs and transactions, so this prototype cannot guarantee anonymity.")}</p>
        <p><strong>{t("4. Information Sharing")}</strong><br/>{t("We do not sell, trade, or otherwise transfer to outside parties your personally identifiable information. This does not include trusted third parties who assist us in operating our system, so long as those parties agree to keep this information confidential.")}</p>
      </div>
    </div>
  );
};

export default Privacy;
