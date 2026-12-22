import { useState, useEffect, useCallback, useRef } from "react";
import { useWeb3 } from "../context/Web3Context";
import { Link } from "react-router-dom";
import { useLanguage } from "../context/LanguageContext";
import { Chakra } from "../components/Chakra";
import {
  CheckCircle2,
  MapPin,
  ShieldCheck,
  LogOut,
  ArrowRight,
  User,
  IdCard,
  BadgeCheck,
} from "lucide-react";
import { API_BASE, useAuth } from "../context/AuthContext";
import { castVote, getVoteStatus } from "../services/api";
import { announceVoiceMessage } from "../lib/voiceAssistant";

interface Candidate {
  id: number;
  name: string;
  party: string;
  voteCount: number;
  symbol: string;
  color: string;
}

interface Eligibility {
  voter_id: string;
  student_name: string;
  branch: string;
  class_name: string;
  batch: string;
  eligible: boolean;
  voted: boolean;
  credential_ready: boolean;
  vote_status?: string;
  tx_hash?: string | null;
}

const COLORS = ["#ff671f", "#1e40af", "#046a38", "#0b1f3a", "#64748b"];
const SYMBOLS = ["🪷", "✋", "🌾", "🚲", "⊘"];

const Voting = () => {
  const { t } = useLanguage();
  const {
    account,
    contract,
    isLoading,
    error,
    electionId,
    electionName,
    connectWallet,
  } = useWeb3();
  const { session, logout } = useAuth();

  const submittingRef = useRef(false);
  const votingRequestRef = useRef(0);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [electionState, setElectionState] = useState<number | null>(null);
  const [hasVoted, setHasVoted] = useState<boolean>(false);
  const [selectedCandidateId, setSelectedCandidateId] = useState<number | null>(
    null,
  );

  const [stage, setStage] = useState<
    "choose" | "review" | "sealing" | "sealed"
  >("choose");
  const [txHash, setTxHash] = useState<string>("");
  const [receiptCandidate, setReceiptCandidate] = useState<Candidate | null>(
    null,
  );
  const [eligibility, setEligibility] = useState<Eligibility | null>(null);
  const [credentialReady, setCredentialReady] = useState(false);
  const [isCheckingEligibility, setIsCheckingEligibility] =
    useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [transactionHash, setTransactionHash] = useState<string | null>(null);

  const loadVotingData = useCallback(async (signal: AbortSignal) => {
    const requestId = ++votingRequestRef.current;
    const voterId = session?.voter_id?.trim();
    if (!voterId) {
      setHasVoted(false);
      return;
    }

    try {
      const eligibilityResponse = await fetch(`${API_BASE}/voter/eligibility`, {
        credentials: "include",
        signal,
      });
      if (requestId !== votingRequestRef.current) return;
      if (!eligibilityResponse.ok) {
        setEligibility(null);
        setIsCheckingEligibility(false);
        return;
      }
      const eligibilityData = (await eligibilityResponse.json()) as Eligibility;
      if (signal.aborted || requestId !== votingRequestRef.current) return;
      setEligibility(eligibilityData);
      setHasVoted(eligibilityData.voted);
      setCredentialReady(eligibilityData.credential_ready);
      setTxHash(eligibilityData.tx_hash || "");
      if (eligibilityData.tx_hash) {
        setTransactionHash(eligibilityData.tx_hash);
      }
      setIsCheckingEligibility(false);

      if (!contract) return;

      const stateResult = await contract.getElectionState();
      if (signal.aborted || requestId !== votingRequestRef.current) return;
      const phase = typeof stateResult.toNumber === "function"
        ? stateResult.toNumber()
        : Number(stateResult);
      setElectionState(phase);

      const countRaw = contract.countCandidates
        ? await contract.countCandidates()
        : await contract.getCountCandidates();
      if (signal.aborted || requestId !== votingRequestRef.current) return;
      const count =
        typeof countRaw.toNumber === "function"
          ? countRaw.toNumber()
          : Number(countRaw);
      const candidatesArray = [];
      for (let i = 1; i <= count; i++) {
        const data = await contract.getCandidate(i);
        if (signal.aborted || requestId !== votingRequestRef.current) return;
        candidatesArray.push({
          id: typeof data[0].toNumber === "function" ? data[0].toNumber() : Number(data[0]),
          name: data[1],
          party: data[2],
          voteCount: typeof data[3].toNumber === "function" ? data[3].toNumber() : Number(data[3]),
          color: COLORS[(i - 1) % COLORS.length],
          symbol: SYMBOLS[(i - 1) % SYMBOLS.length],
        });
      }
      setCandidates(candidatesArray);

      if (!eligibilityData.eligible) return;
      setStage(previous => {
        if (eligibilityData.voted) return "sealed";
        if (["PENDING", "SUBMITTED"].includes(eligibilityData.vote_status || "")) return "sealing";
        if (previous === "review" && phase === 1) return "review";
        if (previous === "sealing" || previous === "sealed") return previous;
        return "choose";
      });
    } catch (error) {
      if (signal.aborted || requestId !== votingRequestRef.current) return;
      console.error("Error loading voting data:", error);
      setIsCheckingEligibility(false);
    }
  }, [contract, session?.voter_id]);

  useEffect(() => {
    if (!contract) return;
    const controller = new AbortController();
    const refresh = () => void loadVotingData(controller.signal);
    const intervalId = window.setInterval(refresh, 5_000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("focus", refreshWhenVisible);
    refresh();
    return () => {
      controller.abort();
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("focus", refreshWhenVisible);
    };
  }, [contract, electionId, loadVotingData]);

  useEffect(() => {
    setCandidates([]);
    setElectionState(null);
    setHasVoted(false);
    setSelectedCandidateId(null);
    setStage("choose");
    setTxHash("");
    setReceiptCandidate(null);
    setEligibility(null);
    setCredentialReady(false);
    setTransactionHash(null);
    setVoteError(null);
    setIsCheckingEligibility(true);
  }, [electionId]);

  useEffect(() => {
    if (stage !== "sealing") return;
    let cancelled = false;
    let timer: number;
    const poll = async () => {
      try {
        const result = await getVoteStatus();
        if (cancelled) return;
        if (result.status === "CONFIRMED" && result.success && result.transaction_hash) {
          setTxHash(result.transaction_hash);
          setTransactionHash(result.transaction_hash);
          setHasVoted(true);
          setCredentialReady(false);
          setStage("sealed");
          setVoteError(null);
          announceVoiceMessage(t("Your vote is confirmed on the blockchain."));
          return;
        }
        if (result.status === "FAILED") {
          setVoteError(result.detail || "Transaction failed. Refresh before retrying.");
          setTransactionHash(null);
          setStage("review");
          return;
        }
      } catch {
        if (!cancelled) setVoteError("Confirmation is unavailable. Your vote may still be pending; do not submit another ballot.");
      }
      if (!cancelled) timer = window.setTimeout(poll, 3000);
    };
    timer = window.setTimeout(poll, 3000);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [stage, t]);

  // NOTA must be registered on-chain by an administrator. A client-only
  // candidate ID would be rejected by the contract as invalid.
  const displayCandidates = candidates;

  const handleReview = () => {
    if (selectedCandidateId && !hasVoted) {
      setStage("review");
    }
  };

  const handleVote = async () => {
    if (stage !== "review" || hasVoted || !selectedCandidateId || isSubmitting || submittingRef.current || transactionHash) return;
    if (!credentialReady) {
      setVoteError(
        "Your secure voting session is not ready. Please authenticate again.",
      );
      return;
    }

    const voterId = session?.voter_id?.trim();
    if (!voterId) {
      setVoteError(
        "Your authenticated voter identity is missing. Please sign in again.",
      );
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setVoteError(null);
    setStage("sealing");

    try {
      const result = await castVote(selectedCandidateId);
      const submittedHash = result.transaction_hash || result.tx_hash || "";
      setTxHash(submittedHash);
      setTransactionHash(submittedHash);
      // Another tab may have reserved a different selection first.
      setReceiptCandidate(result.replayed ? null : chosen || null);
      if (!result.success || result.status !== "CONFIRMED" || !submittedHash) {
        setCredentialReady(false);
        return;
      }
      setHasVoted(true);
      setCredentialReady(false);
      setStage("sealed");
      announceVoiceMessage(
        t("Your vote has been recorded successfully. Your ballot is sealed on the blockchain. Thank you for voting."),
      );

    } catch (error) {
      console.error("Voting error:", error);
      const message =
        error instanceof Error
          ? error.message
          : "Vote submission could not be confirmed. Check status before retrying.";
      setVoteError(message);
      announceVoiceMessage(t(message));
      try {
        const result = await getVoteStatus();
        if (["NONE", "FAILED"].includes(result.status)) setStage("review");
      } catch {
        // Keep polling: a network error cannot prove that a ballot failed.
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-paper py-20 text-ink">
        <Chakra size={80} className="text-saffron mb-4" spin />
        <p className="font-medium text-muted-foreground">
          {t("Connecting to Blockchain...")}
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-paper py-20 text-ink px-6 text-center">
        <h2 className="text-2xl font-bold text-red-600 mb-4">
          {t("Blockchain Connection Failed")}
        </h2>
        <p className="text-muted-foreground mb-4 max-w-md">{t(error)}</p>
        <p className="text-sm">
          {t("Please ensure MetaMask is connected, unlock the account, and refresh the page.")}
        </p>
      </div>
    );
  }

  const chosen = displayCandidates.find((c) => c.id === selectedCandidateId);
  const profileFields = [
    { label: t("Name"), value: session?.name || t("Not available"), icon: User },
    { label: t("USN"), value: session?.usn || t("Not available"), icon: IdCard },
    { label: t("Date of birth"), value: session?.dob || t("Not available"), icon: BadgeCheck },
    {
      label: t("Branch"),
      value: session?.branch || t("Not available"),
      icon: MapPin,
    },
    {
      label: t("Validity"),
      value: session?.validity || t("Not available"),
      icon: BadgeCheck,
    },
  ];

  return (
    <div className="min-h-screen bg-paper-warm text-ink">
      <div className="tricolor-bar h-0.75 w-full" />

      {/* Header */}
      <header className="border-b border-hairline bg-paper">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <Link to="/" className="flex items-center gap-3">
            <Chakra size={28} className="text-ashoka" />
            <span className="font-display text-lg font-semibold">
              {t("Prajatantra")}
            </span>
          </Link>
          <div className="flex items-center gap-6 text-sm">
            <div className="hidden text-right md:block">
              <div className="font-medium text-ink">
                {t("Voter")} · {session?.voter_id || t("Unknown")}
              </div>
              <div className="text-xs text-muted-foreground">
                {account
                  ? t("Network account {account}", {
                      account: `${account.substring(0, 6)}...${account.substring(account.length - 4)}`,
                    })
                  : t("Read-only network session")}
              </div>
            </div>
            <button
              onClick={() => {
                logout().then(() => {
                  window.location.href = "/";
                });
              }}
              className="inline-flex items-center gap-2 rounded-md border border-hairline px-3 py-2 text-sm hover:border-ink"
            >
              <LogOut className="size-4" /> {t("Sign out")}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        {/* Status */}
        <section className="rounded-md border border-hairline bg-paper p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-india-green">
                {t("Election Status")}
              </div>
              <h1 className="mt-2 font-display text-3xl font-semibold md:text-4xl">
                {electionName ||
                  (electionState === 1
                    ? t("Election in Progress")
                    : electionState === 2
                      ? t("Election Ended")
                      : t("Election Not Started"))}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                {electionName && electionState !== null && (
                  <span role="status" className="font-semibold text-ink">
                    {electionState === 1 ? t("Election in Progress")
                      : electionState === 2 ? t("Election Ended") : t("Election Not Started")}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-4" /> {t("Local Constituency")}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 ${eligibility?.eligible ? "text-india-green" : "text-saffron"}`}
                >
                  <ShieldCheck className="size-4" />{" "}
                  {eligibility?.eligible
                    ? t("Eligibility verified")
                    : t("Eligibility pending")}
                </span>
                {hasVoted && (
                  <span className="inline-flex items-center gap-1.5 text-india-green">
                    <CheckCircle2 className="size-4" /> {t("Voted")}
                  </span>
                )}
              </div>
            </div>
            <div className="rounded-md bg-paper-warm px-4 py-3 text-right">
              <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                {t("Private voting session")}
              </div>
              {account ? (
                <div className="font-mono text-sm font-semibold text-india-green mt-1">
                  {t("Connected")}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void connectWallet()}
                  className="mt-1 font-mono text-sm font-semibold text-saffron hover:underline"
                >
                  {t("Connect network")}
                </button>
              )}
            </div>
          </div>
        </section>

        {eligibility?.eligible && !hasVoted && credentialReady && (
          <div
            className="mt-6 flex items-start gap-3 rounded-md border border-india-green/30 bg-india-green-light p-4 text-sm text-india-green"
            role="status"
          >
            <ShieldCheck className="mt-0.5 size-5 shrink-0" />
            <div>
              <strong>{t("Secure voting session ready.")}</strong>{" "}
              {t("Your one-time credential is protected in an HttpOnly cookie and will be consumed when you submit your ballot.")}
            </div>
          </div>
        )}

        <section className="mt-10 rounded-md border border-hairline bg-paper p-6 md:p-8">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-saffron">
                {t("Registered voter")}
              </div>
              <h2 className="mt-2 font-display text-2xl font-semibold">
                {t("Voter profile")}
              </h2>
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {profileFields.map(({ label, value, icon: Icon }) => (
              <div
                key={label}
                className="rounded-md border border-hairline bg-paper-warm p-4"
              >
                <div className="flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-muted-foreground">
                  <Icon className="size-4 text-saffron" />
                  {label}
                </div>
                <div className="mt-3 text-base font-semibold text-ink">
                  {value}
                </div>
              </div>
            ))}
          </div>
        </section>

        {stage === "sealed" ? (
          <Receipt
            candidate={receiptCandidate}
            txHash={txHash}
            onReset={() => {
              if (!hasVoted) setStage("choose");
            }}
          />
        ) : (
          <>
            {isCheckingEligibility ? (
              <section className="mt-10 rounded-md border border-hairline bg-paper p-8 text-center text-muted-foreground">
                {t("Checking your voter eligibility…")}
              </section>
            ) : !eligibility?.eligible ? (
              <section
                className="mt-10 rounded-md border border-saffron/40 bg-saffron/5 p-8"
                aria-labelledby="eligibility-heading"
              >
                <div className="text-xs uppercase tracking-[0.2em] text-saffron">
                  {t("Eligibility check")}
                </div>
                <h2
                  id="eligibility-heading"
                  className="mt-2 font-display text-2xl font-semibold"
                >
                  {eligibility
                    ? t("You are not eligible to vote yet")
                    : t("We could not confirm your eligibility")}
                </h2>
                <p className="mt-3 text-sm text-muted-foreground">
                  {eligibility
                    ? t("Your face was authenticated, but your CSBS ID card has not been approved by the administrator. Please register your details or contact the election administrator.")
                    : t("Please register your details or contact the election administrator before trying again.")}
                </p>
                {eligibility && (
                  <div className="mt-5 grid gap-2 rounded-md border border-hairline bg-paper p-4 text-sm sm:grid-cols-2">
                    <span>
                      <strong>{t("USN")}:</strong> {eligibility.voter_id}
                    </span>
                    <span>
                      <strong>{t("Name")}:</strong>{" "}
                      {eligibility.student_name || t("Not available")}
                    </span>
                    <span>
                      <strong>{t("Class")}:</strong>{" "}
                      {eligibility.class_name || t("Not registered")}
                    </span>
                    <span>
                      <strong>{t("Branch")}:</strong>{" "}
                      {eligibility.branch || t("Not registered")}
                    </span>
                  </div>
                )}
              </section>
            ) : (
              <>
                {/* Cast */}
                <section className="mt-10">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <div className="text-xs uppercase tracking-[0.2em] text-saffron">
                        {electionState === 1 ? t("Cast your vote") : t("Election Status")}
                      </div>
                      <h2 className="mt-2 font-display text-2xl font-semibold">
                        {electionState === 1 ? t("Choose one candidate") : t("List of candidates")}
                      </h2>
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {t("{count} candidates", { count: displayCandidates.length })}
                    </div>
                  </div>

                  {electionState !== 1 ? (
                    <div className="mt-6 p-8 text-center rounded-md border border-hairline bg-paper text-muted-foreground">
                      {electionState === null ? t("Connecting to Blockchain...") : electionState === 0
                        ? t("The election has not started yet.")
                        : t("The election has ended.")}
                      {electionState === 0 && displayCandidates.length > 0 && (
                        <ul className="mt-4 divide-y divide-hairline text-left">
                          {displayCandidates.map(candidate => (
                            <li key={candidate.id} className="flex justify-between gap-3 py-3">
                              <strong className="text-ink">{candidate.name}</strong>
                              <span>{candidate.party}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : stage === "review" && chosen ? (
                    <div className="mt-6 rounded-md border border-saffron/40 bg-saffron/5 p-5">
                      <div className="text-xs uppercase tracking-[0.2em] text-saffron">
                        {t("Locked ballot selection")}
                      </div>
                      <div className="mt-2 font-display text-xl font-semibold">
                        {chosen.name}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {chosen.party}
                      </div>
                    </div>
                  ) : displayCandidates.length === 0 ? (
                    <div className="mt-6 p-8 text-center rounded-md border border-hairline bg-paper text-muted-foreground">
                      {t("No candidates are currently registered.")}
                    </div>
                  ) : (
                    <fieldset className="mt-6 grid gap-3">
                      <legend className="sr-only">{t("List of candidates")}</legend>
                      {displayCandidates.map((c) => {
                        const active = selectedCandidateId === c.id;
                        return (
                          <div key={c.id}>
                            <button
                              type="button"
                              aria-pressed={active}
                              onClick={() => setSelectedCandidateId(c.id)}
                              className={`flex w-full items-center gap-5 rounded-md border p-5 text-left transition ${
                                active
                                  ? "border-saffron bg-saffron/5 shadow-[0_8px_24px_-16px_rgba(255,103,31,0.5)]"
                                  : "border-hairline bg-paper hover:border-ink/30"
                              }`}
                            >
                              <span
                                className="flex size-14 items-center justify-center rounded-md text-2xl"
                                style={{
                                  backgroundColor: `${c.color}15`,
                                  color: c.color,
                                }}
                              >
                                {c.symbol}
                              </span>
                              <div className="flex-1">
                                <div className="font-display text-lg font-semibold">
                                  {c.name}
                                </div>
                                <div className="text-sm text-muted-foreground">
                                  {c.party}
                                </div>
                              </div>
                              <span
                                className={`flex size-6 items-center justify-center rounded-full border-2 ${
                                  active
                                    ? "border-saffron bg-saffron"
                                    : "border-hairline"
                                }`}
                              >
                                {active && (
                                  <span className="size-2 rounded-full bg-paper" />
                                )}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </fieldset>
                  )}
                </section>

                {stage === "review" && chosen && (
                  <section
                    className="mt-8 rounded-md border border-saffron/40 bg-saffron/5 p-6"
                    aria-labelledby="review-heading"
                  >
                    <div className="text-xs uppercase tracking-[0.2em] text-saffron">
                      {t("Final review")}
                    </div>
                    <h3
                      id="review-heading"
                      className="mt-2 font-display text-2xl font-semibold"
                    >
                      {t("Confirm your selection")}
                    </h3>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {t("You selected")} <strong>{chosen.name}</strong>.{" "}
                      {t("Once you confirm, your private one-time credential records one final vote. No voter ID is sent with the ballot, and a submitted vote cannot be changed.")}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={!chosen || isSubmitting || Boolean(transactionHash)}
                        onClick={handleVote}
                        aria-busy={isSubmitting}
                        className="inline-flex items-center gap-2 rounded-md bg-saffron px-4 py-2 text-sm font-semibold text-paper hover:bg-saffron/90 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isSubmitting ? t("Submitting vote...") : t("Confirm and seal")}{" "}
                        {!isSubmitting && <ArrowRight className="size-4" />}
                      </button>
                    </div>
                    <div aria-live="polite" className="mt-4 text-sm space-y-1">
                      {isSubmitting && (
                        <p className="text-amber-700">
                          {t("Submitting your vote to the blockchain...")}
                        </p>
                      )}

                      {voteError && (
                        <p role="alert" className="text-red-700 font-medium">
                          {t(voteError)}
                        </p>
                      )}

                      {transactionHash && (
                        <p className="text-emerald-700 font-medium">
                          {t("Vote recorded. Transaction:")}{" "}
                          <code className="break-all bg-emerald-50 px-1.5 py-0.5 rounded font-mono text-xs text-ink">{transactionHash}</code>
                        </p>
                      )}
                    </div>
                  </section>
                )}

                {/* Sticky review bar */}
                {electionState === 1 && stage === "choose" && (
                  <div className="sticky bottom-6 mt-10 flex flex-wrap items-center justify-between gap-3 rounded-md border border-hairline bg-ink px-6 py-4 text-paper shadow-[0_20px_50px_-20px_rgba(11,31,58,0.5)]">
                    <div className="text-sm">
                      {chosen ? (
                        <span>
                          {t("Selected:")}{" "}
                          <span className="font-semibold">{chosen.name}</span> ·{" "}
                          {chosen.party}
                        </span>
                      ) : (
                        <span className="text-paper/60">
                          {t("Select a candidate to continue")}
                        </span>
                      )}
                    </div>
                    <button
                      disabled={!chosen || hasVoted}
                      onClick={handleReview}
                      className="inline-flex items-center gap-2 rounded-md bg-saffron px-5 py-2.5 text-sm font-semibold text-paper disabled:cursor-not-allowed disabled:bg-paper/20"
                    >
                      {t("Review & confirm")} <ArrowRight className="size-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {stage === "sealing" && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 backdrop-blur">
            <div className="flex flex-col items-center px-6 text-center text-paper">
              <Chakra size={120} className="text-saffron" spin />
              <div className="mt-6 font-display text-2xl">
                {t("Sealing your ballot on chain…")}
              </div>
              {voteError && <p role="alert" className="mt-4 max-w-md text-center">{t(voteError)}</p>}
              <Link to="/" className="mt-4 underline">{t("Return home")}</Link>
              <div className="mt-2 font-mono text-xs text-paper/60">
                {t("Waiting for blockchain confirmation. You can safely return to this page.")}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

function Receipt({
  candidate,
  txHash,
  onReset,
}: {
  candidate: Candidate | null;
  txHash: string;
  onReset: () => void;
}) {
  const { t } = useLanguage();
  return (
    <section className="mt-10 overflow-hidden rounded-md border border-india-green/40 bg-paper">
      <div className="flex items-center gap-3 bg-india-green px-6 py-3 text-paper">
        <CheckCircle2 className="size-5" />
        <span className="text-sm font-semibold">
          {t("Your vote has been sealed on chain")}
        </span>
      </div>
      <div className="grid gap-8 p-8 md:grid-cols-[1.2fr_1fr]">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
            {t("Receipt")}
          </div>
          <h2 className="mt-2 font-display text-3xl font-semibold">
            {t("Thank you for voting.")}
          </h2>
          <p className="mt-3 text-sm text-muted-foreground">
            {t("Keep this transaction hash to check confirmation on the configured blockchain. Ballot choices are public on the ledger; the service retains a private voter-to-transaction mapping.")}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              onClick={() => window.print()}
              className="rounded-md border border-hairline px-4 py-2 text-sm font-medium hover:border-ink"
            >
              {t("Print receipt")}
            </button>
            <button
              onClick={onReset}
              className="rounded-md px-4 py-2 text-sm text-muted-foreground hover:text-ink"
            >
              {t("Back to dashboard")}
            </button>
          </div>
        </div>
        <dl className="space-y-3 rounded-md bg-paper-warm p-6 font-mono text-xs">
          <Row k={t("Constituency")} v={t("Local / Dev Network")} />
          <Row k={t("Tx hash")} v={txHash || t("Pending confirmation")} />
          {candidate && (
            <Row k={t("Selection")} v={`${candidate.name} · ${candidate.party}`} />
          )}
          <Row k={t("Chain")} v={t("Configured network")} />
        </dl>
      </div>
    </section>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-2">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="min-w-0 break-all text-ink">{v}</dd>
    </div>
  );
}

export default Voting;
