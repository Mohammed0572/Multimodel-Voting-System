import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { CalendarClock, Database, GraduationCap, ListOrdered, Play, RefreshCw, Search, Square, UserRoundPlus, UsersRound } from "lucide-react";
import { NoticeIcon } from "../components/NoticeIcon";
import { Chakra } from "../components/Chakra";
import { Link } from "react-router-dom";
import { CandidateMark } from "../components/CandidateMark";
import { useWeb3 } from "../context/Web3Context";
import { useDemoTransactions } from "../lib/useDemoTransactions";
import { useLanguage } from "../context/LanguageContext";
import { API_BASE } from "../context/AuthContext";
import {
  generateAuditPdf,
  downloadAuditJson,
  AuditReportData,
} from "../services/auditReportGenerator";

type Status = {
  message: string;
  type: string;
  values?: Record<string, string>;
};

type Student = {
  usn: string;
  branch: string;
  className: string;
  batch: string;
  number: number;
  role: string;
  studentName: string;
  idVerified: boolean;
  faceUpdatePending: boolean;
  hasVoted: boolean;
  verifiedBy: string | null;
  verifiedAt: string | null;
};

type CandidateResult = {
  id: number;
  name: string;
  party: string;
  votes: string;
};

type PendingAction = "candidate" | "start" | "end" | "new-election" | null;

const Admin = () => {
  const { t } = useLanguage();
  const {
    account,
    contract,
    isLoading,
    error,
    electionId,
    connectWallet,
    deployElection,
    refreshElection,
  } = useWeb3();
  const pendingRef = useRef(false);
  const voterActionRef = useRef(false);
  const stateRequestRef = useRef(0);
  const resultsRequestRef = useRef(0);
  const [candidateName, setCandidateName] = useState("");
  const [candidateParty, setCandidateParty] = useState("");
  const [electionName, setElectionName] = useState("");
  const [savedElectionName, setSavedElectionName] = useState("");
  const [isSavingElectionName, setIsSavingElectionName] = useState(false);
  const [contractOwner, setContractOwner] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ message: "", type: "" });
  const [electionState, setElectionState] = useState<number | null>(null);
  const [electionStateError, setElectionStateError] = useState<string | null>(null);
  const [studentSearch, setStudentSearch] = useState("");
  const [students, setStudents] = useState<Student[]>([]);
  const [turnoutError, setTurnoutError] = useState<string | null>(null);
  const [backendElectionId, setBackendElectionId] = useState("");
  const [isLoadingStudents, setIsLoadingStudents] = useState(true);
  const [updatingStudentUsn, setUpdatingStudentUsn] = useState<string | null>(null);
  const [results, setResults] = useState<CandidateResult[]>([]);
  const [isLoadingResults, setIsLoadingResults] = useState(true);
  const [resultsError, setResultsError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const wallet = useDemoTransactions(pendingAction !== null, electionState === 2);
  const walletBusy = pendingAction !== null || wallet.blocked;
  const [isExportingAudit, setIsExportingAudit] = useState(false);

  const loadState = useCallback(async () => {
    const requestId = ++stateRequestRef.current;
    try {
      const stateResult = await contract.getElectionState();
      const nextState =
        typeof stateResult.toNumber === "function"
          ? stateResult.toNumber()
          : Number(stateResult);
      if (!Number.isInteger(nextState) || nextState < 0 || nextState > 2) {
        throw new Error("The contract returned an invalid election state.");
      }
      if (requestId !== stateRequestRef.current) return false;
      setElectionState(nextState);
      setElectionStateError(null);
      return true;
    } catch (loadError) {
      if (requestId !== stateRequestRef.current) return false;
      console.error("Unable to refresh the on-chain election state:", loadError);
      setElectionStateError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to refresh the on-chain election state.",
      );
      return false;
    }
  }, [contract]);

  const loadResults = useCallback(async (background = false) => {
    const requestId = ++resultsRequestRef.current;
    if (!contract) {
      if (requestId === resultsRequestRef.current) {
        setResults([]);
        setResultsError("The deployed voting contract is not connected.");
        setIsLoadingResults(false);
      }
      return;
    }

    if (!background) setIsLoadingResults(true);
    setResultsError(null);
    try {
      const countRaw = contract.countCandidates
        ? await contract.countCandidates()
        : await contract.getCountCandidates();
      const count = Number(countRaw.toString());
      if (!Number.isSafeInteger(count) || count < 0) {
        throw new Error("The contract returned an invalid candidate count.");
      }

      const candidateRows = await Promise.all(
        Array.from({ length: count }, async (_, index) => {
          const candidate = await contract.getCandidate(index + 1);
          return {
            id: Number(candidate[0].toString()),
            name: String(candidate[1]),
            party: String(candidate[2]),
            // Keep the on-chain integer as a decimal string to avoid rounding.
            votes: candidate[3].toString(),
          };
        }),
      );
      if (requestId === resultsRequestRef.current) setResults(candidateRows);
    } catch (resultsLoadError) {
      if (requestId !== resultsRequestRef.current) return;
      console.error("Unable to load on-chain election results:", resultsLoadError);
      setResultsError(
        resultsLoadError instanceof Error
          ? resultsLoadError.message
          : "Unable to read election results from the blockchain.",
      );
    } finally {
      if (requestId === resultsRequestRef.current) setIsLoadingResults(false);
    }
  }, [contract]);

  const updateStatus = useCallback((
    message: string,
    type: string,
    values?: Status["values"],
  ) => {
    setStatus({ message, type, values });
  }, []);

  useEffect(() => {
    if (!status.message || status.type === "info") return;
    const timer = window.setTimeout(() => setStatus({ message: "", type: "" }), 9000);
    return () => window.clearTimeout(timer);
  }, [status]);

  const loadStudents = useCallback(async (background = false) => {
    if (!background) setIsLoadingStudents(true);
    try {
      const response = await fetch(`${API_BASE}/admin/voters`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(
          response.status === 401 || response.status === 403
            ? "Admin session expired. Log in again to manage the voter registry."
            : data.detail || "Unable to load the CSBS voter registry.",
        );
      }
      const data = await response.json();
      const nextStudents = Array.isArray(data.students) ? data.students : [];
      setStudents(nextStudents);
      if (
        nextStudents.some((student: Student) => typeof student.hasVoted !== "boolean")
      ) {
        setTurnoutError(
          "The backend has not loaded voter participation data yet. Restart the backend, then refresh turnout.",
        );
      } else {
        if (typeof data.election_id === "string") {
          setBackendElectionId(data.election_id.toLowerCase());
        }
        setTurnoutError(null);
      }
    } catch (studentError) {
      console.error(studentError);
      setTurnoutError(
        studentError instanceof Error
          ? studentError.message
          : "Unable to refresh voter participation from the backend.",
      );
      if (!background) {
        updateStatus(
          studentError instanceof Error
            ? studentError.message
            : "Unable to load the CSBS registry from SQLite.",
          "error",
        );
      }
    } finally {
      if (!background) setIsLoadingStudents(false);
    }
  }, [updateStatus]);

  useEffect(() => {
    if (contract) loadState();
  }, [contract, loadState]);

  useEffect(() => {
    void loadResults();
  }, [loadResults]);

  useEffect(() => {
    if (!contract) return;
    const sync = () => {
      if (document.visibilityState !== "visible" || pendingRef.current) return;
      void loadState();
      void loadResults(true);
    };
    const interval = window.setInterval(sync, 5000);
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [contract, loadState, loadResults]);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/election`, { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load the election name.");
        return response.json();
      })
      .then((data) => {
        if (!cancelled) {
          const name = String(data.name || "");
          setElectionName(name);
          setSavedElectionName(name);
          if (typeof data.election_id === "string") {
            setBackendElectionId(data.election_id.toLowerCase());
          }
        }
      })
      .catch((loadError) => console.error(loadError));
    return () => {
      cancelled = true;
    };
  }, [electionId]);

  useEffect(() => {
    if (!contract) return;
    void contract.owner().then((owner: string) => setContractOwner(owner));
  }, [contract]);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  useEffect(() => {
    if (electionState !== 1) return;
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void loadStudents(true);
    };
    const intervalId = window.setInterval(() => {
      void loadStudents(true);
    }, 10_000);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("focus", refreshWhenVisible);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("focus", refreshWhenVisible);
    };
  }, [electionState, loadStudents]);

  const handleEligibilityVerification = async (student: Student) => {
    if (voterActionRef.current) return;
    voterActionRef.current = true;
    setUpdatingStudentUsn(student.usn);
    try {
      const response = await fetch(
        `${API_BASE}/admin/voters/${encodeURIComponent(student.usn)}/verify`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ verified: !student.idVerified }),
        },
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(
          response.status === 401 || response.status === 403
            ? "Admin session expired. Log in again to verify this ID card."
            : data.detail || "Unable to update ID-card verification.",
        );
      }
      setStudents((current) =>
        current.map((item) =>
          item.usn === student.usn
            ? { ...item, idVerified: !student.idVerified }
            : item,
        ),
      );
      updateStatus(
        student.idVerified
          ? "{usn} marked as not verified."
          : "{usn} marked as eligible after ID-card check.",
        "success",
        { usn: student.usn },
      );
    } catch (verificationError) {
      console.error(verificationError);
      updateStatus(
        verificationError instanceof Error
          ? verificationError.message
          : "Unable to save the ID-card verification.",
        "error",
      );
    } finally {
      voterActionRef.current = false;
      setUpdatingStudentUsn(null);
    }
  };

  const handleApproveFaceUpdate = async (student: Student) => {
    if (
      voterActionRef.current ||
      !window.confirm(t("Activate the replacement face for {usn} after checking their identity?", {
        usn: student.usn,
      }))
    ) return;
    voterActionRef.current = true;
    setUpdatingStudentUsn(student.usn);
    try {
      const response = await fetch(
        `${API_BASE}/admin/voters/${encodeURIComponent(student.usn)}/approve-face-update`,
        { method: "POST", credentials: "include" },
      );
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.detail || "Unable to approve the face update.");
      }
      setStudents((current) =>
        current.map((item) =>
          item.usn === student.usn ? { ...item, faceUpdatePending: false } : item,
        ),
      );
      updateStatus("Replacement face profile approved for {usn}.", "success", { usn: student.usn });
    } catch (approvalError) {
      updateStatus(
        approvalError instanceof Error ? approvalError.message : "Unable to approve the face update.",
        "error",
      );
    } finally {
      voterActionRef.current = false;
      setUpdatingStudentUsn(null);
    }
  };

  const handleDeleteVoter = async (student: Student) => {
    if (voterActionRef.current) return;
    if (
      !window.confirm(
        t(
          "Delete voter {usn}? This disables login and removes their face profile. Voting history is retained.",
          { usn: student.usn },
        ),
      )
    ) {
      return;
    }

    voterActionRef.current = true;
    try {
      const response = await fetch(
        `${API_BASE}/admin/voters/${encodeURIComponent(student.usn)}`,
        {
          method: "DELETE",
          credentials: "include",
        },
      );
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.detail || "Unable to delete voter.");
      }
      setStudents((current) =>
        current.filter((item) => item.usn !== student.usn),
      );
      updateStatus("{usn} was deleted.", "success", { usn: student.usn });
    } catch (deleteError) {
      console.error(deleteError);
      updateStatus(
        deleteError instanceof Error
          ? deleteError.message
          : "Unable to delete voter.",
        "error",
      );
    } finally {
      voterActionRef.current = false;
    }
  };

  const handleAddCandidate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pendingAction || pendingRef.current) return;
    if (!candidateName.trim() || !candidateParty.trim()) {
      updateStatus("Please fill all candidate fields.", "error");
      return;
    }
    if (electionState !== 0) {
      updateStatus(
        "Candidates can only be added before an election starts. Deploy a new election contract to create another election.",
        "error",
      );
      return;
    }
    if (!contract) {
      updateStatus(
        "The deployed voting contract is not connected.",
        "error",
      );
      return;
    }

    pendingRef.current = true;
    setPendingAction("candidate");
    let previousCandidateCount: number | null = null;
    try {
      const transactionAccount = account || (await connectWallet());
      if (!transactionAccount) {
        updateStatus(
          "MetaMask connection was cancelled or no account was selected.",
          "error",
        );
        return;
      }
      const owner = await contract.owner();
      if (owner.toLowerCase() !== transactionAccount.toLowerCase()) {
        updateStatus(
          "Only the contract owner can add candidates. Switch MetaMask to {owner}.",
          "error",
          { owner },
        );
        return;
      }
      const count = contract.countCandidates
        ? await contract.countCandidates()
        : await contract.getCountCandidates();
      previousCandidateCount = Number(count.toString());
      updateStatus("Processing transaction on blockchain...", "info");
      await wallet.send(transactionAccount, options =>
        contract.addCandidate(candidateName.trim(), candidateParty.trim(), options));
      await loadResults();
      updateStatus("Candidate added successfully!", "success");
      setCandidateName("");
      setCandidateParty("");
    } catch (candidateError) {
      console.error(candidateError);
      if (previousCandidateCount !== null) {
        try {
          const count = contract.countCandidates
            ? await contract.countCandidates()
            : await contract.getCountCandidates();
          if (Number(count.toString()) === previousCandidateCount + 1 &&
              (await contract.getCandidate(previousCandidateCount + 1))[1] === candidateName.trim() &&
              (await contract.getCandidate(previousCandidateCount + 1))[2] === candidateParty.trim()) {
            await loadResults();
            setCandidateName("");
            setCandidateParty("");
            updateStatus(
              "Candidate was added on-chain; the wallet response was delayed.",
              "success",
            );
            return;
          }
        } catch (recoveryError) {
          console.error("Could not confirm candidate state on-chain:", recoveryError);
        }
      }
      const errorMessage =
        candidateError instanceof Error
          ? candidateError.message
          : String(candidateError);
      updateStatus(
        errorMessage.includes("Not authorized")
          ? "Only the contract owner can add candidates. Switch MetaMask to the deploying account."
          : "Failed to add candidate: {detail}",
        "error",
        { detail: errorMessage },
      );
    } finally {
      pendingRef.current = false;
      setPendingAction(null);
    }
  };

  const handleStartElection = async () => {
    if (pendingAction || pendingRef.current) return;
    if (!electionName.trim() || electionName.trim() !== savedElectionName) {
      updateStatus("Save the election name before starting the election.", "error");
      return;
    }
    if (!contract) {
      updateStatus(
        "The deployed voting contract is not connected.",
        "error",
      );
      return;
    }

    pendingRef.current = true;
    setPendingAction("start");
    try {
      const transactionAccount = account || (await connectWallet());
      if (!transactionAccount) {
        updateStatus(
          "MetaMask connection was cancelled or no account was selected.",
          "error",
        );
        return;
      }
      const [owner, currentState] = await Promise.all([
        contract.owner(),
        contract.getElectionState(),
      ]);
      if (owner.toLowerCase() !== transactionAccount.toLowerCase()) {
        updateStatus(
          "Only the contract owner can start the election.",
          "error",
        );
        return;
      }
      if (Number(currentState.toString()) !== 0) {
        updateStatus("The election has already started or ended.", "error");
        return;
      }
      updateStatus("Processing transaction on blockchain...", "info");
      await wallet.send(transactionAccount, options => contract.startElection(options));
      const stateLoaded = await loadState();
      updateStatus(
        stateLoaded
          ? "Election started successfully!"
          : "Election started on-chain, but the dashboard could not refresh its state.",
        stateLoaded ? "success" : "error",
      );
    } catch (startError) {
      console.error(startError);
      try {
        const currentState = Number(
          (await contract.getElectionState()).toString(),
        );
        if (currentState === 1) {
          await loadState();
          updateStatus(
            "Election started on-chain; the wallet response was delayed.",
            "success",
          );
          return;
        }
      } catch (recoveryError) {
        console.error("Could not confirm election state on-chain:", recoveryError);
      }
      const errorMessage =
        startError instanceof Error ? startError.message : String(startError);
      updateStatus("Failed to start election: {detail}", "error", { detail: errorMessage });
    } finally {
      pendingRef.current = false;
      setPendingAction(null);
    }
  };

  const handleEndElection = async () => {
    if (pendingAction || pendingRef.current) return;
    if (!contract) {
      updateStatus(
        "The deployed voting contract is not connected.",
        "error",
      );
      return;
    }

    if (!window.confirm(t("End this election permanently? No further ballots can be accepted."))) return;
    pendingRef.current = true;
    setPendingAction("end");
    try {
      const transactionAccount = account || (await connectWallet());
      if (!transactionAccount) {
        updateStatus(
          "MetaMask connection was cancelled or no account was selected.",
          "error",
        );
        return;
      }
      updateStatus("Processing transaction on blockchain...", "info");
      await wallet.send(transactionAccount, options => contract.endElection(options));
      const [stateLoaded] = await Promise.all([loadState(), loadResults()]);
      updateStatus(
        stateLoaded
          ? "Election ended successfully!"
          : "Election ended on-chain, but the dashboard could not refresh its state.",
        stateLoaded ? "success" : "error",
      );
    } catch (endError) {
      console.error(endError);
      try {
        const currentState = Number(
          (await contract.getElectionState()).toString(),
        );
        if (currentState === 2) {
          await Promise.all([loadState(), loadResults()]);
          updateStatus(
            "Election ended on-chain; the wallet response was delayed.",
            "success",
          );
          return;
        }
      } catch (recoveryError) {
        console.error("Could not confirm election state on-chain:", recoveryError);
      }
      updateStatus(
        endError instanceof Error
          ? "Failed to end election: {detail}"
          : "Failed to end election. Ensure you are the owner and it is currently active.",
        "error",
        endError instanceof Error ? { detail: endError.message } : undefined,
      );
    } finally {
      pendingRef.current = false;
      setPendingAction(null);
    }
  };

  const handleCreateNewElection = async () => {
    if (pendingRef.current || electionState !== 2) return;
    const name = electionName.trim();
    if (!name) {
      updateStatus("Enter a name for the new election.", "error");
      return;
    }
    if (!contract) {
      updateStatus("The current voting contract is not connected.", "error");
      return;
    }

    pendingRef.current = true;
    setPendingAction("new-election");
    try {
      const transactionAccount = account || (await connectWallet());
      if (!transactionAccount) {
        updateStatus(
          "MetaMask connection was cancelled or no account was selected.",
          "error",
        );
        return;
      }

      const currentOwner = await contract.owner();
      if (currentOwner.toLowerCase() !== transactionAccount.toLowerCase()) {
        updateStatus(
          "Only the current contract owner can create an election. Switch MetaMask to {owner}.",
          "error",
          { owner: currentOwner },
        );
        return;
      }

      let newContractAddress = wallet.deployment;
      if (!newContractAddress) {
        const relayerAddress = await contract.relayer();
        updateStatus("Deploying the new election contract with MetaMask...", "info");
        newContractAddress = await wallet.send(transactionAccount, ({ from, nonce }) =>
          nonce === undefined
            ? deployElection(relayerAddress, from)
            : deployElection(relayerAddress, from, nonce),
        );
      }
      const response = await fetch(`${API_BASE}/admin/election/activate`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contract_address: newContractAddress,
          owner_address: transactionAccount,
          name,
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        if (data.detail) throw new Error(data.detail);
        updateStatus(
          "The new contract was deployed at {address}, but could not be activated.",
          "error",
          { address: newContractAddress },
        );
        return;
      }

      const election = await response.json();
      wallet.activated(transactionAccount);
      setElectionName(election.name);
      setSavedElectionName(election.name);
      setCandidateName("");
      setCandidateParty("");
      setBackendElectionId(election.election_id.toLowerCase());
      setResults([]);
      setElectionState(null);
      setResultsError(null);
      setIsLoadingResults(true);
      await refreshElection();
      await loadStudents();
      updateStatus("New election created and active.", "success");
    } catch (createError) {
      console.error("Unable to create the new election:", createError);
      updateStatus(
        createError instanceof Error
          ? createError.message
          : "Unable to create the new election.",
        "error",
      );
    } finally {
      pendingRef.current = false;
      setPendingAction(null);
    }
  };

  const handleSaveElectionName = async () => {
    const name = electionName.trim();
    if (!name) {
      updateStatus("Enter a name for this election before saving.", "error");
      return;
    }
    setIsSavingElectionName(true);
    try {
      const response = await fetch(`${API_BASE}/admin/election`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.detail || "Unable to save election name.");
      }
      setElectionName(name);
      setSavedElectionName(name);
      updateStatus("Election name saved and shown in the voting portal.", "success");
      await refreshElection().catch(() =>
        updateStatus("Election name saved. Waiting for the dashboard to reconnect.", "error"));
    } catch (saveError) {
      updateStatus(
        saveError instanceof Error ? saveError.message : "Unable to save election name.",
        "error",
      );
    } finally {
      setIsSavingElectionName(false);
    }
  };

  const fetchAuditData = async (): Promise<AuditReportData> => {
    const response = await fetch(`${API_BASE}/admin/election/audit`, {
      credentials: "include",
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.detail || "Unable to retrieve cryptographic audit data.");
    }
    return (await response.json()) as AuditReportData;
  };

  const handleExportAuditPdf = async () => {
    setIsExportingAudit(true);
    try {
      updateStatus("Generating signed cryptographic election audit report...", "info");
      const auditData = await fetchAuditData();
      generateAuditPdf(auditData);
      updateStatus("Official Cryptographic Audit Report (PDF) downloaded!", "success");
    } catch (err: any) {
      console.error(err);
      updateStatus(err.message || "Failed to generate audit report PDF.", "error");
    } finally {
      setIsExportingAudit(false);
    }
  };

  const handleExportAuditJson = async () => {
    setIsExportingAudit(true);
    try {
      updateStatus("Fetching machine-readable cryptographic audit package...", "info");
      const auditData = await fetchAuditData();
      downloadAuditJson(auditData);
      updateStatus("Machine-readable audit JSON downloaded!", "success");
    } catch (err: any) {
      console.error(err);
      updateStatus(err.message || "Failed to export audit JSON.", "error");
    } finally {
      setIsExportingAudit(false);
    }
  };

  const filteredStudents = useMemo(() => {
    const query = studentSearch.trim().toLowerCase();
    if (!query) return students;
    return students.filter((student) =>
      student.usn.toLowerCase().includes(query),
    );
  }, [studentSearch, students]);

  const finalOutcome = useMemo(() => {
    if (electionState !== 2 || isLoadingResults || resultsError) return null;
    if (results.length === 0) {
      return { kind: "no-votes" as const, winners: [] as CandidateResult[] };
    }

    const highestVoteCount = results.reduce(
      (highest, candidate) =>
        BigInt(candidate.votes) > highest ? BigInt(candidate.votes) : highest,
      0n,
    );
    if (highestVoteCount === 0n) {
      return { kind: "no-votes" as const, winners: [] as CandidateResult[] };
    }

    const winners = results.filter(
      (candidate) => BigInt(candidate.votes) === highestVoteCount,
    );
    return {
      kind: winners.length === 1 ? ("winner" as const) : ("tie" as const),
      winners,
    };
  }, [electionState, isLoadingResults, results, resultsError]);

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600" />
      </div>
    );
  }

  const electionLabel =
    electionState === 1
      ? t("Active")
      : electionState === 2
        ? t("Ended")
        : t("Not Started");
  const connectedElectionId = String(
    contract?.address || contract?.options?.address || "",
  ).toLowerCase();
  const electionSessionMismatch = Boolean(
    backendElectionId &&
      connectedElectionId &&
      backendElectionId !== connectedElectionId,
  );

  return (
    <div className="admin-dashboard">
      <div className="admin-hero mb-6">
        <Chakra size={248} className="admin-watermark" />
        <div>
          <p className="admin-eyebrow">{t("CLASS ELECTION / ADMIN CONSOLE")}</p>
          <h1 className="text-3xl sm:text-4xl font-bold font-heading text-[#112e51]">
            {t("admin.title")}
          </h1>
          <p className="text-[#565c65] mt-2">
            {t("CSBS voter registry, election controls, and candidate management in one place.")}
          </p>
        </div>
        <div className="admin-status-pill" data-phase={electionState}>
          <span className="admin-status-dot" /> {electionLabel}
        </div>
      </div>

      {status.message && (
        <div
          role={status.type === "error" ? "alert" : "status"}
          className={`portal-toast pointer-events-none fixed top-4 left-1/2 z-50 w-[min(92vw,34rem)] -translate-x-1/2 rounded-lg border px-5 py-4 text-sm shadow-lg break-words ${status.type === "error" ? "border-red-300 bg-red-50 text-red-900" : status.type === "success" ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-blue-300 bg-blue-50 text-blue-900"}`}
        >
          <NoticeIcon type={status.type} />
          <strong>{t("voter.status")}</strong>{" "}
          {t(status.message, status.values?.detail
            ? { ...status.values, detail: t(status.values.detail) }
            : status.values)}
        </div>
      )}

      {error && (
        <div className="gov-alert-error mb-6 rounded-sm" role="status">
          <strong>{t("Blockchain unavailable:")}</strong> {t(error)}{" "}
          {t("The voter registry and ID-card checks below remain available.")}
        </div>
      )}

      <section
        className="admin-roster-card mb-8"
        aria-labelledby="results-heading"
      >
        <div className="admin-section-heading">
          <div>
            <p className="admin-eyebrow">{t("ON-CHAIN TALLY")}</p>
            <h2 id="results-heading">{t("Candidate results")}</h2>
            <p className="mt-1 text-sm text-[#565c65]">
              {t("Aggregate vote counts read directly from the deployed voting contract.")}
            </p>
          </div>
          <button
            type="button"
            className="gov-button"
            onClick={() => { void loadState(); void loadResults(); }}
            disabled={isLoadingResults || !contract}
          >
            <RefreshCw size={15} aria-hidden="true" />
            {isLoadingResults ? t("Refreshing…") : t("Refresh results")}
          </button>
        </div>
        {resultsError && (
          <p className="gov-alert-error m-4 rounded-sm" role="status">
            {t(resultsError)}
          </p>
        )}
        {finalOutcome?.kind === "winner" && (
          <div
            className="m-4 rounded-sm border border-[#046a38]/30 bg-[#ecfdf3] px-4 py-3 text-[#046a38]"
            role="status"
          >
            <strong>{t("Election winner:")}</strong> {finalOutcome.winners[0].name}
            {finalOutcome.winners[0].party
              ? ` (${finalOutcome.winners[0].party})`
              : ""}
            <span>{" "}{t("with {count} votes.", { count: finalOutcome.winners[0].votes })}</span>
          </div>
        )}
        {finalOutcome?.kind === "tie" && (
          <div
            className="m-4 rounded-sm border border-[#f2c078] bg-[#fff8eb] px-4 py-3 text-[#9a5a00]"
            role="status"
          >
            <strong>{t("Election ended in a tie:")}</strong>{" "}
            {finalOutcome.winners
              .map((candidate) => t("{name} ({count} votes)", {
                name: candidate.name,
                count: candidate.votes,
              }))
              .join(", ")}
          </div>
        )}
        {finalOutcome?.kind === "no-votes" && (
          <div
            className="m-4 rounded-sm border border-[#f2c078] bg-[#fff8eb] px-4 py-3 text-[#9a5a00]"
            role="status"
          >
            {t("The election ended with no votes recorded. There is no winner.")}
          </div>
        )}
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t("Candidate")}</th>
                <th>{t("voting.party")}</th>
                <th>{t("Votes received")}</th>
              </tr>
            </thead>
            <tbody>
              {results.map((candidate) => (
                <tr key={candidate.id}>
                  <td className="font-semibold text-[#112e51]">
                    <CandidateMark name={candidate.name} id={candidate.id} />{candidate.name}
                  </td>
                  <td>{candidate.party || t("Independent")}</td>
                  <td className="font-mono font-bold">{candidate.votes}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!isLoadingResults && !resultsError && results.length === 0 && (
            <p className="py-8 text-center text-slate-500">
              {t("No candidates have been added to this election yet.")}
            </p>
          )}
        </div>
        <p className="px-4 pb-4 text-xs text-slate-500">
          Election status and candidate totals refresh every 5 seconds.
        </p>
      </section>

      {/* Cryptographic Election Audit & Official Reports Section */}
      <section
        className={`gov-card mt-8 border-2 ${
          electionState === 2
            ? "border-amber-300 bg-linear-to-br from-amber-50/50 via-white to-amber-50/30"
            : "border-slate-200"
        }`}
        aria-label={t("Cryptographic Audit and Election Reports")}
      >
        <div className="flex flex-col items-start gap-4 border-b border-hairline p-6">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-ashoka/10 text-ashoka">
              <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </div>
            <div>
              <h2 className="text-xl font-bold font-heading text-[#112e51]">
                {t("Cryptographic Election Audit & Official Reports")}
              </h2>
              <p className="text-xs text-slate-500">
                {t("Official Election Commission signed audit package with block hashes, transaction receipts, and digital signature")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExportAuditPdf}
              disabled={isExportingAudit}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0b1f3a] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#ff671f] transition-colors disabled:opacity-50 cursor-pointer"
            >
              <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
                <polyline points="10 9 9 9 8 9" />
              </svg>
              {isExportingAudit ? t("Generating PDF…") : t("Export Official Audit Report (PDF)")}
            </button>

            <button
              type="button"
              onClick={handleExportAuditJson}
              disabled={isExportingAudit}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              {t("Download Audit JSON")}
            </button>

            <Link
              to="/results"
              target="_blank"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ashoka hover:underline ml-1"
            >
              <span>{t("View Public Dashboard")}</span>
              <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                <polyline points="15 3 21 3 21 9" />
                <line x1="10" y1="14" x2="21" y2="3" />
              </svg>
            </Link>
          </div>
        </div>

        <div className="p-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <span className="font-semibold text-slate-500 uppercase tracking-wider block text-[10px]">
                {t("Cryptographic Audit Scheme")}
              </span>
              <span className="font-bold text-slate-800 text-sm mt-1 block">
                {t("SHA-256 Digest + ECDSA Signatures")}
              </span>
              <span className="text-slate-500 text-[11px] mt-1 block">
                {t("Certifies block hashes & transaction receipts")}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <span className="font-semibold text-slate-500 uppercase tracking-wider block text-[10px]">
                {t("Election Relayer Authority")}
              </span>
              <span className="font-mono text-slate-800 text-xs mt-1 block truncate" title={contractOwner || t("Relayer")}>
                {contractOwner || t("Connected to Smart Contract")}
              </span>
              <span className="text-slate-500 text-[11px] mt-1 block">
                {t("Official signer for confirmed ballots")}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <span className="font-semibold text-slate-500 uppercase tracking-wider block text-[10px]">
                {t("Ballot Privacy Guarantee")}
              </span>
              <span className="font-bold text-emerald-700 text-sm mt-1 block">
                {t("One-Way Credential Hashing")}
              </span>
              <span className="text-slate-500 text-[11px] mt-1 block">
                {t("Prevents double-voting without linking USN")}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section
        className="admin-overview-grid"
        aria-label={t("CSBS election overview")}
      >
        <div className="admin-stat-card admin-stat-primary">
          <span className="admin-stat-label"><UsersRound size={16} aria-hidden="true" />{t("Eligible voters")}</span>
          <strong>{students.length}</strong>
          <span>{t("CSBS students in SQLite")}</span>
        </div>
        <div className="admin-stat-card">
          <span className="admin-stat-label"><Database size={16} aria-hidden="true" />{t("USN branch")}</span>
          <strong>CB</strong>
          <span>{t("Computer Science & Business Systems")}</span>
        </div>
        <div className="admin-stat-card">
          <span className="admin-stat-label"><GraduationCap size={16} aria-hidden="true" />{t("Batches")}</span>
          <strong>2023 + 2024</strong>
          <span>{t("1KG23 and 1KG24 intake")}</span>
        </div>
        <div className="admin-stat-card">
          <span className="admin-stat-label"><ListOrdered size={16} aria-hidden="true" />{t("Registry range")}</span>
          <strong>001–059 + 400</strong>
          <span>{t("Complete class register")}</span>
        </div>
      </section>

      <section
        className="admin-roster-card mt-8"
        aria-labelledby="roster-heading"
      >
        <div className="admin-section-heading">
          <div>
            <p className="admin-eyebrow">{t("VOTER ELIGIBILITY")}</p>
            <h2 id="roster-heading">{t("CSBS student distribution")}</h2>
          </div>
          <span className="admin-count-badge">
            {t("{count} shown", { count: filteredStudents.length })}
          </span>
        </div>
        <div className="admin-distribution">
          <div
            className="admin-donut"
            aria-label={t("{count} CSBS students, all in the CB branch", { count: students.length })}
          >
            <span>
              {students.length}
              <small>CSBS</small>
            </span>
          </div>
          <div className="admin-legend">
            <div>
              <span className="admin-legend-swatch" />
              <div>
                <strong>CB · CSBS</strong>
                <small>
                  {t("{count} students · {percent}% of loaded eligible voters", {
                    count: students.length,
                    percent: students.length ? 100 : 0,
                  })}
                </small>
              </div>
            </div>
            <p>
              {t("Loaded live from the protected SQLite voter registry. Other branches are intentionally excluded by the API query.")}
            </p>
          </div>
        </div>
        <div className="admin-roster-toolbar">
          <div>
            <h3>{t("Eligible student USNs")}</h3>
            <p>{t("Loaded from the protected SQLite voter registry")}</p>
          </div>
          <label className="admin-search">
            <Search size={16} aria-hidden="true" />
            <input
              value={studentSearch}
              onChange={(event) => setStudentSearch(event.target.value)}
              placeholder={t("Search USN, e.g. 1KG23CB042")}
              aria-label={t("Search eligible student USNs")}
            />
          </label>
        </div>
        <div className="admin-table-wrap">
          {isLoadingStudents && (
            <p className="py-10 text-center text-slate-500">
              {t("Loading CSBS students from SQLite…")}
            </p>
          )}
          {!isLoadingStudents && (
            <>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{t("USN")}</th>
                    <th>{t("Name")}</th>
                    <th>{t("Class")}</th>
                    <th>{t("Branch")}</th>
                    <th>{t("Batch")}</th>
                    <th>{t("ID-card check")}</th>
                    <th>{t("Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((student) => (
                    <tr key={student.usn}>
                      <td>{student.number}</td>
                      <td className="font-mono font-semibold text-[#112e51]">
                        {student.usn}
                      </td>
                      <td>{student.studentName || t("Name not provided")}</td>
                      <td>{student.className}</td>
                      <td>
                        <span className="admin-code-chip">
                          {student.branch}
                        </span>
                      </td>
                      <td>{student.batch}</td>
                      <td>
                        {student.faceUpdatePending && (
                          <button
                            type="button"
                            disabled={updatingStudentUsn === student.usn}
                            className="admin-unverified mr-2 disabled:opacity-60"
                            onClick={() => handleApproveFaceUpdate(student)}
                            title={t("Approve only after checking the voter’s physical ID card")}
                          >
                            {updatingStudentUsn === student.usn ? t("Saving…") : t("Approve face update")}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={updatingStudentUsn === student.usn}
                          className={
                            `${student.idVerified
                              ? "admin-eligible"
                              : "admin-unverified"} disabled:cursor-wait disabled:opacity-60`
                          }
                          onClick={() => handleEligibilityVerification(student)}
                          title={t("Toggle physical ID-card verification")}
                          aria-busy={updatingStudentUsn === student.usn}
                        >
                          {updatingStudentUsn === student.usn
                            ? t("Saving…")
                            : student.idVerified
                              ? t("ID verified")
                              : t("Verify ID card")}
                        </button>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="admin-unverified"
                          onClick={() => handleDeleteVoter(student)}
                          title={t("Delete {usn}", { usn: student.usn })}
                        >
                          {t("Delete")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredStudents.length === 0 && (
                <p className="py-10 text-center text-slate-500">
                  {t("No eligible CSBS USN matches that search.")}
                </p>
              )}
            </>
          )}
        </div>
      </section>

      <section
        className="admin-roster-card mb-8"
        aria-labelledby="turnout-heading"
      >
        <div className="admin-section-heading">
          <div>
            <p className="admin-eyebrow">{t("CURRENT ELECTION SESSION")}</p>
            <h2 id="turnout-heading">{t("Voter participation")}</h2>
            <p className="mt-1 text-sm text-[#565c65]">
              {electionName || t("Current election")} · {electionLabel}
              {electionState === 1 ? ` · ${t("refreshes automatically every 10 seconds")}` : ""}
            </p>
          </div>
          <button
            type="button"
            className="gov-button"
            onClick={() => void loadStudents()}
            disabled={isLoadingStudents}
          >
            {isLoadingStudents ? t("Refreshing…") : t("Refresh turnout")}
          </button>
        </div>
        {turnoutError ? (
          <p className="gov-alert-error m-4 rounded-sm" role="alert">
            {t(turnoutError)}
          </p>
        ) : electionSessionMismatch ? (
          <p className="gov-alert-error m-4 rounded-sm" role="alert">
            {t("The frontend and backend are connected to different election sessions. Stop make demo with Ctrl+C, then run make demo again before relying on voter participation.")}
          </p>
        ) : electionState === 0 || electionState === null ? (
          <p className="px-4 py-8 text-center text-slate-500">
            {t("Start the election to view voter participation for this session.")}
          </p>
        ) : (
          <>
            <p className="px-4 pb-3 text-sm font-semibold text-[#112e51]">
              {t("{voted} of {eligible} eligible voters have voted.", {
                voted: students.filter((student) => student.hasVoted).length,
                eligible: students.filter((student) => student.idVerified).length,
              })}
            </p>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t("USN")}</th>
                    <th>{t("Name")}</th>
                    <th>{t("ID-card check")}</th>
                    <th>{t("Voting status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student) => (
                    <tr key={student.usn}>
                      <td className="font-mono font-semibold text-[#112e51]">
                        {student.usn}
                      </td>
                      <td>{student.studentName || t("Name not provided")}</td>
                      <td>{student.idVerified ? t("Approved") : t("Pending")}</td>
                      <td>
                        <span className={student.hasVoted ? "admin-eligible" : "admin-unverified"}>
                          {student.hasVoted
                            ? t("Voted")
                            : student.idVerified
                              ? t("Not voted")
                              : t("Not eligible yet")}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {students.length === 0 && (
                <p className="py-8 text-center text-slate-500">
                  {t("No voters are loaded in the registry.")}
                </p>
              )}
            </div>
          </>
        )}
      </section>

      {wallet.message && (
        <div role="status" className="gov-alert-info mt-6 mx-auto max-w-5xl rounded-sm">
          {wallet.message}
          {wallet.acknowledge && (
            <button className="gov-button ml-2" type="button" onClick={wallet.acknowledge}>
              I checked MetaMask and no request remains
            </button>
          )}
        </div>
      )}
      <div className="admin-controls grid grid-cols-1 md:grid-cols-2 gap-6 w-full mt-6">
        <div className="admin-control-card p-6 sm:p-7">
          <div className="flex items-center gap-3 mb-6">
            <UserRoundPlus className="control-icon" aria-hidden="true" />
            <h2 className="text-xl font-bold font-heading text-[#112e51]">
              {t("admin.reg_candidate")}
            </h2>
          </div>
          <form onSubmit={handleAddCandidate} className="space-y-4">
            <p className="wallet-addresses text-xs text-slate-500 break-all">
              {t("Connected wallet:")} {account || t("Not connected")}
              <br />
              {t("Contract owner:")} {contractOwner || t("Loading...")}
            </p>
            {!account && (
              <button
                type="button"
                className="btn-primary"
                onClick={() => void connectWallet()}
              >
                {t("Connect MetaMask")}
              </button>
            )}
            <div>
              <label className="gov-input-label" htmlFor="candidateName">
                {t("admin.cand_name")}
              </label>
              <input
                id="candidateName"
                type="text"
                value={candidateName}
                required
                onChange={(event) => setCandidateName(event.target.value)}
                placeholder={t("e.g. John Doe")}
                className="gov-input"
              />
            </div>
            <div>
              <label className="gov-input-label" htmlFor="candidateParty">
                {t("admin.cand_party")}
              </label>
              <input
                id="candidateParty"
                type="text"
                value={candidateParty}
                required
                onChange={(event) => setCandidateParty(event.target.value)}
                placeholder={t("e.g. Independent")}
                className="gov-input"
              />
            </div>
            <button
              type="submit"
              className="gov-button mt-2"
              disabled={electionState !== 0 || walletBusy}
            >
              {pendingAction === "candidate" ? t("Adding candidate…") : t("admin.add_btn")}
            </button>
          </form>
        </div>
        <div className="admin-control-card p-6 sm:p-7">
          <div className="flex items-center gap-3 mb-6">
            <CalendarClock className="control-icon" aria-hidden="true" />
            <h2 className="text-xl font-bold font-heading text-[#112e51]">
              {t("admin.schedule")}
            </h2>
          </div>
          <p className="font-bold mb-4">
            {t("Current state:")}{" "}
            <span className="admin-status-pill" data-phase={electionState}><span className="admin-status-dot" />{electionLabel}</span>
          </p>
          {electionStateError && (
            <p className="gov-alert-error mb-4 rounded-sm" role="alert">
              {t("Election state could not be refreshed: {detail}", {
                detail: t(electionStateError),
              })}
            </p>
          )}
          <div className="mb-5 max-w-xl">
            <label className="gov-input-label" htmlFor="electionName">
              {electionState === 2 ? t("New election name") : t("Election name")}
            </label>
            <div className="flex flex-wrap gap-3">
              <input
                id="electionName"
                type="text"
                maxLength={120}
                value={electionName}
                onChange={(event) => setElectionName(event.target.value)}
                placeholder={t("e.g. CSBS Student Council Election {year}", {
                  year: electionState === 2 ? 2027 : 2026,
                })}
                className="gov-input min-w-64 flex-1"
                disabled={
                  (electionState !== 0 && electionState !== 2) ||
                  isSavingElectionName ||
                  pendingAction !== null
                }
              />
              <button
                type="button"
                className="gov-button"
                onClick={() =>
                  electionState === 2
                    ? void handleCreateNewElection()
                    : void handleSaveElectionName()
                }
                disabled={
                  (electionState !== 0 && electionState !== 2) ||
                  isSavingElectionName ||
                  pendingAction !== null ||
                  (electionState === 2 && (wallet.blocked || !electionName.trim()))
                }
              >
                {pendingAction === "new-election"
                  ? t("Creating election…")
                  : isSavingElectionName
                    ? t("Saving…")
                    : electionState === 2
                      ? wallet.deployment ? "Activate deployed election" : t("Create new election")
                      : t("Save election name")}
              </button>
            </div>
            <p className="mt-1 text-sm text-[#565c65]">
              {wallet.deployment ? (
                <>Already deployed at <code className="break-all">{wallet.deployment}</code>.
                  Activate this election without another MetaMask transaction.</>
              ) : electionState === 2
                ? t("Deploy a fresh contract and activate this election for all voters.")
                : t("Set the name before starting. Voters will see it on the voting page.")}
            </p>
          </div>
          {electionState === 0 && !isLoadingResults && !resultsError && (
            <p className="mb-3 text-sm font-medium text-[#112e51]">
              {results.length === 0
                ? "Add at least one candidate before starting the election."
                : `${results.length} registered: ${results.map(candidate => candidate.name).join(", ")}`}
            </p>
          )}
          <div className="flex flex-wrap gap-4">
            <button
              type="button"
              className="btn-primary"
              onClick={handleStartElection}
              disabled={
                electionState !== 0 ||
                results.length === 0 || Boolean(resultsError) || isSavingElectionName ||
                walletBusy ||
                !electionName.trim() ||
                electionName.trim() !== savedElectionName
              }
            >
              <Play size={15} aria-hidden="true" />
              {pendingAction === "start" ? t("Starting election…") : t("Start Election")}
            </button>
            <button
              type="button"
              className="btn-primary bg-danger hover:bg-danger-dark border-transparent text-white"
              onClick={handleEndElection}
              disabled={electionState !== 1 || walletBusy}
            >
              <Square size={14} aria-hidden="true" />
              {pendingAction === "end" ? t("Ending election…") : t("End Election")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Admin;
