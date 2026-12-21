import { useLanguage } from "../context/LanguageContext";

const Terms = () => {
  const { t } = useLanguage();
  return (
    <div className="gov-panel p-6 sm:p-8 max-w-4xl w-full fade-in">
      <h1 className="text-3xl font-bold font-heading text-[#112e51] mb-6">{t("Terms of Service")}</h1>
      <div className="space-y-4 text-[#565c65]">
        <p><strong>{t("1. Acceptance of Terms")}</strong><br/>{t("By accessing and using this Multi-Model Blockchain-Based Voting System, you accept and agree to be bound by the terms and provision of this agreement.")}</p>
        <p><strong>{t("2. Pilot Program Restrictions")}</strong><br/>{t("This system is currently in a pilot phase (2026). Use of this portal is restricted to authorized personnel, testing entities, and specifically registered voters participating in the pilot program.")}</p>
        <p><strong>{t("3. User Conduct")}</strong><br/>{t("Users are strictly prohibited from attempting to breach, manipulate, or compromise the blockchain ledger, biometric verification systems, or any associated infrastructure. Any such attempts will be logged and reported to the relevant authorities.")}</p>
        <p><strong>{t("4. Modification of Service")}</strong><br/>{t("The Prajatantra e-Voting Platform reserves the right to modify or discontinue, temporarily or permanently, the system with or without notice.")}</p>
      </div>
    </div>
  );
};

export default Terms;
