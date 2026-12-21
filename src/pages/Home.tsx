import { Link } from "react-router-dom";
import { Chakra } from "../components/Chakra";
import { useLanguage } from "../context/LanguageContext";
import {
  ShieldCheck,
  Fingerprint,
  ScanFace,
  ArrowRight,
  Lock,
  Languages,
  Eye,
} from "lucide-react";

export default function Home() {
  const { t, lang } = useLanguage();

  return (
    <div className="min-h-screen bg-paper text-ink">
      {/* HERO */}
      <section className="border-b border-hairline">
        <div className="mx-auto grid max-w-7xl gap-16 px-6 py-24 md:grid-cols-[1.1fr_0.9fr] md:py-32">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-india-green/30 bg-india-green/5 px-3 py-1 text-xs font-medium text-india-green">
              <span className="size-1.5 rounded-full bg-india-green" />
              {t("Prototype · Configured test network")}
            </div>
            <h1 className={`font-display font-semibold leading-tight tracking-tight ${
              lang === "en" ? "text-5xl md:text-7xl" : "text-[clamp(1.65rem,3.3vw,2.75rem)]"
            }`}>
              {t("Your vote.")}
              <br />
              <span className="text-saffron">
                {t("Sealed on chain.")}
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
              {t("Prajatantra is a voting prototype that verifies your voter ID and face and records your vote on a blockchain.")}
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-md bg-saffron px-6 py-3 text-sm font-semibold text-paper shadow-sm hover:bg-saffron/90"
              >
                {t("Secure Login")}{" "}
                <ArrowRight className="size-4" />
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-md border border-india-blue/30 bg-paper px-6 py-3 text-sm font-semibold text-india-blue shadow-sm hover:bg-india-blue/5"
              >
                {t("Register ID Card")}
              </Link>
              <Link
                to="/results"
                className="inline-flex items-center gap-2 rounded-md border border-ashoka/30 bg-ashoka/5 px-6 py-3 text-sm font-semibold text-ashoka shadow-sm hover:bg-ashoka/10"
              >
                {t("Live Results")}
              </Link>
              <a
                href="#how"
                className="inline-flex items-center gap-2 rounded-md border border-ink/20 px-6 py-3 text-sm font-semibold text-ink hover:border-ink"
              >
                {t("How it works")}
              </a>
            </div>
            <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-3 text-xs uppercase tracking-[0.18em] text-muted-foreground">
              <span>{t("Open-source prototype")}</span>
              <span className="text-hairline">·</span>
              <span>{t("Local or test network")}</span>
              <span className="text-hairline">·</span>
              <span>{t("Face API integrated")}</span>
              <span className="text-hairline">·</span>
              <span>{t("MIT licensed")}</span>
            </div>
          </div>

          <div className="relative flex items-center justify-center">
            <div className="absolute inset-0 -z-10 rounded-full bg-linear-to-br from-saffron/10 via-paper to-india-green/10 blur-3xl" />
            <Chakra size={320} className="h-auto max-w-full text-ashoka" spin />
          </div>
        </div>
      </section>

      {/* MULTIMODAL AUTH */}
      <section className="bg-ink text-paper">
        <div className="mx-auto max-w-7xl px-6 py-24">
          <div className="max-w-2xl">
            <div className="text-xs uppercase tracking-[0.2em] text-saffron">
              {t("Multimodal authentication")}
            </div>
            <h2 className="mt-3 font-display text-4xl font-semibold text-paper md:text-5xl">
              {t("A clear path from identity to ballot.")}
            </h2>
            <p className="mt-4 text-paper/70">
              {t("Enter your voter ID and verify your face. Once you confirm your choice, the server signs and submits your test vote.")}
            </p>
          </div>
          <div className="mt-16 grid gap-px overflow-hidden rounded-md border border-paper/10 bg-paper/10 md:grid-cols-2">
            {[
              {
                icon: Fingerprint,
                title: t("Voter ID"),
                body: t("Your voter identifier is normalized before it is sent to the face-authentication service."),
              },
              {
                icon: ScanFace,
                title: t("Face Verification"),
                body: t("A short sequence of camera frames is sent to the configured authentication API for verification."),
              },
            ].map((f) => (
              <div key={f.title} className="bg-ink p-8">
                <f.icon className="size-7 text-saffron" />
                <div className="mt-6 font-display text-xl font-semibold text-paper">
                  {f.title}
                </div>
                <p className="mt-2 text-sm leading-relaxed text-paper/65">
                  {f.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how" className="bg-paper-warm">
        <div className="mx-auto max-w-7xl px-6 py-24">
          <div className="flex items-end justify-between gap-8">
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-india-green">
                {t("How it works")}
              </div>
              <h2 className="mt-3 font-display text-4xl font-semibold md:text-5xl">
                {t("From verification to immutable record.")}
              </h2>
            </div>
            <div className="hidden text-right text-sm text-muted-foreground md:block">
              {t("Prototype flow")}
              <br />
              <span className="font-mono text-ink">{t("4 guided steps")}</span>
            </div>
          </div>

          <ol className="mt-16 grid gap-10 md:grid-cols-4">
            {[
              {
                n: "01",
                t: t("Verify"),
                d: t("Confirm your voter ID and registration."),
              },
              {
                n: "02",
                t: t("Authenticate"),
                d: t("Pass biometric and face verification."),
              },
              {
                n: "03",
                t: t("Cast"),
                d: t("Choose your candidate. Review. Confirm."),
              },
              {
                n: "04",
                t: t("Sealed"),
                d: t("The signed vote is recorded on the blockchain."),
              },
            ].map((s) => (
              <li key={s.n} className="border-t-2 border-saffron pt-6">
                <div className="font-mono text-xs text-muted-foreground">
                  {s.n}
                </div>
                <div className="mt-2 font-display text-2xl font-semibold">
                  {s.t}
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {s.d}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* BLOCKCHAIN TRANSPARENCY */}
      <section id="chain" className="border-t border-hairline">
        <div className="mx-auto max-w-7xl px-6 py-24">
          <div className="grid gap-16 md:grid-cols-[1fr_1.2fr]">
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-ashoka">
                {t("Public ledger")}
              </div>
              <h2 className="mt-3 font-display text-4xl font-semibold md:text-5xl">
                {t("Every ballot, publicly verifiable.")}
              </h2>
              <p className="mt-4 text-muted-foreground">
                {t("Use the transaction hash to check the record on the selected network. This demo does not guarantee ballot secrecy.")}
              </p>
              <a
                href="#chain"
                className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-ashoka hover:underline"
              >
                {t("View network details")} <ArrowRight className="size-4" />
              </a>
            </div>
            <div className="rounded-md border border-hairline bg-paper-warm p-8">
              <div className="grid gap-6 sm:grid-cols-3 border-b border-hairline pb-6">
                {[
                  { k: t("Network"), v: t("Configured testnet") },
                  { k: t("Receipt"), v: t("Transaction hash") },
                  { k: t("Identity"), v: t("Off-chain") },
                ].map((s) => (
                  <div key={s.k}>
                    <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                      {s.k}
                    </div>
                    <div className="mt-1 font-display text-2xl font-semibold">
                      {s.v}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-6 space-y-3 font-mono text-xs text-muted-foreground">
                <div className="flex justify-between">
                  <span>#4218902</span>
                  <span>0x7a3f…b91c</span>
                  <span>11:42:17</span>
                </div>
                <div className="flex justify-between">
                  <span>#4218901</span>
                  <span>0xc02e…41a8</span>
                  <span>11:42:14</span>
                </div>
                <div className="flex justify-between">
                  <span>#4218900</span>
                  <span>0x9d11…ee03</span>
                  <span>11:42:11</span>
                </div>
                <div className="flex justify-between">
                  <span>#4218899</span>
                  <span>0x1f88…7a2d</span>
                  <span>11:42:08</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECURITY & ACCESSIBILITY */}
      <section id="security" className="bg-paper-warm">
        <div className="mx-auto grid max-w-7xl gap-16 px-6 py-24 md:grid-cols-2">
          <div className="rounded-md border border-hairline bg-paper p-10">
            <Lock className="size-8 text-saffron" />
            <h3 className="mt-6 font-display text-2xl font-semibold">
              {t("End-to-end security")}
            </h3>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
              <li className="flex gap-3">
                <ShieldCheck className="mt-0.5 size-4 text-india-green" />{" "}
                {t("Authentication frames are sent only to the configured API")}
              </li>
              <li className="flex gap-3">
                <ShieldCheck className="mt-0.5 size-4 text-india-green" /> {t("One-time credentials help prevent duplicate votes")}
              </li>
              <li className="flex gap-3">
                <ShieldCheck className="mt-0.5 size-4 text-india-green" />{" "}
                {t("Smart-contract rules reject inactive elections and duplicate votes")}
              </li>
            </ul>
          </div>
          <div className="rounded-md border border-hairline bg-paper p-10">
            <Eye className="size-8 text-ashoka" />
            <h3 className="mt-6 font-display text-2xl font-semibold">
              {t("Accessible to every Indian")}
            </h3>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
              <li className="flex gap-3">
                <Languages className="mt-0.5 size-4 text-ashoka" />{" "}
                {t("Choose from six languages")}
              </li>
              <li className="flex gap-3">
                <ShieldCheck className="mt-0.5 size-4 text-ashoka" /> {t("Semantic controls, live status messages, and keyboard-friendly flows")}
              </li>
              <li className="flex gap-3">
                <ShieldCheck className="mt-0.5 size-4 text-ashoka" /> {t("Clear recovery guidance for camera, wallet, and network failures")}
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-hairline">
        <div className="mx-auto max-w-4xl px-6 py-24">
          <div className="text-xs uppercase tracking-[0.2em] text-saffron">
            {t("Frequently asked")}
          </div>
          <h2 className="mt-3 font-display text-4xl font-semibold md:text-5xl">
            {t("Questions, answered.")}
          </h2>
          <div className="mt-12 divide-y divide-hairline border-y border-hairline">
            {[
              {
                q: t("Is my vote anonymous?"),
                a: t("No. The server links your voter ID to a transaction that publicly records your choice."),
              },
              {
                q: t("What if I lose connectivity mid-vote?"),
                a: t("Reconnect and check your vote status before trying again."),
              },
              {
                q: t("Can I verify my vote later?"),
                a: t("Yes. Look up the transaction hash on your receipt on the configured network."),
              },
              {
                q: t("Who runs the nodes?"),
                a: t("The local demo runs a Ganache node. Other deployments depend on the selected network."),
              },
            ].map((f, i) => (
              <details key={i} className="group py-6">
                <summary className="flex cursor-pointer list-none items-center justify-between font-display text-lg font-medium">
                  {f.q}
                  <span className="text-saffron transition group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  {f.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-ink text-paper">
        <div className="tricolor-bar h-0.75 w-full" />
        <div className="mx-auto max-w-7xl px-6 py-16">
          <div className="grid gap-10 md:grid-cols-4">
            <div className="md:col-span-2">
              <div className="flex items-center gap-3">
                <Chakra size={28} className="text-saffron" />
                <span className="font-display text-lg font-semibold">
                  {t("Prajatantra")}
                </span>
              </div>
              <p className="mt-4 max-w-sm text-sm text-paper/60">
                {t("An open-source voting-system prototype for exploring identity verification, wallet signing, and blockchain-backed records.")}
              </p>
            </div>
            <div className="text-sm">
              <div className="mb-3 text-[10px] uppercase tracking-[0.18em] text-paper/40">
                {t("Citizens")}
              </div>
              <ul className="space-y-2 text-paper/80">
                <li>
                  <Link to="/voting">{t("Vote status")}</Link>
                </li>
                <li>
                  <Link to="/contact">{t("Contact the project team")}</Link>
                </li>
                <li>
                  <Link to="/accessibility">{t("Accessibility")}</Link>
                </li>
              </ul>
            </div>
            <div className="text-sm">
              <div className="mb-3 text-[10px] uppercase tracking-[0.18em] text-paper/40">
                {t("Transparency")}
              </div>
              <ul className="space-y-2 text-paper/80">
                <li>
                  <Link to="/analytics">{t("Election results")}</Link>
                </li>
                <li>
                  <Link to="/terms">{t("Project scope")}</Link>
                </li>
                <li>
                  <Link to="/admin">{t("Administrator audit reports")}</Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-paper/10 pt-6 text-xs text-paper/50">
            <div>
              © {new Date().getFullYear()} {t("Government of India")} · {t("All rights reserved")}
            </div>
            <div className="font-mono">
              {" "}
              {t("Configured network · prototype")}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
