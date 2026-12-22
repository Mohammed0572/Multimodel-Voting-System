import { useEffect, useState } from "react";
import type Web3 from "web3";
import { useWeb3 } from "../context/Web3Context";
import voting from "../contracts/Voting.json";
import { isValidContractAddress } from "../utils/blockchain";

type Pool = Record<string, Record<string, { nonce: string }>>;
type Options = { from: string; nonce?: number };
type Check = {
  account: string;
  warning?: string;
  nonce?: number;
  interrupted?: boolean;
  deployment?: string;
  checkedElection?: string;
};

const storageKey = (account: string) => "prajatantra:1337:wallet:" + account.toLowerCase();

function transactions(pool: Pool, account: string) {
  const entry = Object.entries(pool).find(([sender]) => sender.toLowerCase() === account.toLowerCase());
  return entry ? Object.values(entry[1]) : [];
}

// A future nonce is invisible to eth_getTransactionCount("pending") on Ganache.
// Read both parts of its pool directly. All signing still goes through MetaMask.
async function inspect(account: string): Promise<Check> {
  try {
    const response = await fetch("http://127.0.0.1:7545", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(4000),
      body: JSON.stringify([
        { id: 1, jsonrpc: "2.0", method: "eth_chainId", params: [] },
        { id: 2, jsonrpc: "2.0", method: "eth_getTransactionCount", params: [account, "latest"] },
        { id: 3, jsonrpc: "2.0", method: "txpool_content", params: [] },
      ]),
    });
    if (!response.ok) throw new Error();
    const replies = await response.json();
    const result = (id: number) => replies.find((reply: { id: number }) => reply.id === id)?.result;
    const nonce = Number(result(2));
    if (Number(result(1)) !== 1337 || !/^0x[\da-f]+$/i.test(result(2)) || !Number.isSafeInteger(nonce)) {
      throw new Error();
    }
    const pool = result(3);
    const queued = transactions(pool.queued, account);
    if (queued.length) {
      const first = Math.min(...queued.map(tx => Number(tx.nonce)));
      return { account, warning: `A transaction is queued at nonce ${first}. Ganache expects ${nonce}. Check MetaMask Activity before trying again.` };
    }
    if (transactions(pool.pending, account).length) {
      return { account, warning: "Ganache has a pending transaction. Wait for confirmation before submitting another." };
    }
    if (sessionStorage.getItem(storageKey(account))) {
      return { account, interrupted: true, warning: "A wallet request was interrupted. Check MetaMask Activity and the election state before retrying." };
    }
    return { account, nonce };
  } catch {
    return { account, warning: "Cannot verify the local transaction queue. Check Ganache on port 7545 and allow session storage." };
  }
}

// A reload can land between a successful deployment and the HTTP activation.
// Only offer the latest block's matching creation, never an arbitrary address.
async function latestDeployment(web3: Web3, account: string, relayer: string) {
  const block = await web3.eth.getBlock("latest", true);
  const input = voting.bytecode + relayer.slice(2).padStart(64, "0");
  const creation = block.transactions.find(tx =>
    !tx.to && tx.from.toLowerCase() === account.toLowerCase() &&
    tx.input.toLowerCase() === input.toLowerCase());
  if (!creation) return;
  const receipt = await web3.eth.getTransactionReceipt(creation.hash);
  if (receipt?.status && receipt.contractAddress && isValidContractAddress(receipt.contractAddress)) {
    return receipt.contractAddress;
  }
}

export function useDemoTransactions(busy: boolean, ended: boolean) {
  const { account, contract, electionId, web3 } = useWeb3();
  const demo = import.meta.env.VITE_DEMO_GANACHE === "true" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
  const [check, setCheck] = useState<Check>();
  const [revision, setRevision] = useState(0);
  const recoveryId = ended && web3 && contract ? electionId : undefined;
  const current = demo && account && check?.account === account ? check : undefined;

  useEffect(() => {
    if (!demo || !account) return;
    let cancelled = false;
    let timer: number;
    async function refresh(sender: string) {
      const next = await inspect(sender);
      if (!busy && recoveryId && web3 && (!next.warning || next.interrupted)) {
        try {
          const address = await latestDeployment(web3, sender, await contract.relayer());
          next.checkedElection = recoveryId;
          if (address && address.toLowerCase() !== recoveryId.toLowerCase()) {
            next.deployment = address;
            next.warning = undefined;
            next.interrupted = false;
          }
        } catch {
          next.warning = "Could not check the last deployment. Check the wallet connection.";
        }
      }
      if (cancelled) return;
      setCheck(next);
      if (busy || next.warning) {
        timer = window.setTimeout(() => void refresh(sender), 3000);
      }
    }
    void refresh(account);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [account, busy, contract, demo, recoveryId, revision, web3]);

  async function send<T>(from: string, submit: (options: Options) => Promise<T>) {
    if (!demo) return submit({ from });
    const next = await inspect(from);
    setCheck(next);
    if (next.warning) throw new Error(next.warning);
    // The wallet may have connected for the first time on this click, or
    // another tab may have completed a deployment since the last check.
    if (recoveryId && web3) {
      const address = await latestDeployment(web3, from, await contract.relayer());
      if (address && address.toLowerCase() !== recoveryId.toLowerCase()) {
        throw new Error("A contract was already deployed. Activate it instead of deploying again.");
      }
    }
    const key = storageKey(from);
    sessionStorage.setItem(key, "pending");
    try {
      return await submit({ from, nonce: next.nonce });
    } finally {
      sessionStorage.removeItem(key);
    }
  }

  const interrupted = current?.interrupted && !busy;
  return {
    send,
    blocked: Boolean(demo && account && (!current || current.warning || current.checkedElection !== recoveryId)),
    deployment: recoveryId && current?.checkedElection === recoveryId ? current.deployment : undefined,
    activated: (sender: string) => {
      if (demo) sessionStorage.removeItem(storageKey(sender));
    },
    message: busy && demo && (!current?.warning || current.interrupted)
      ? "Waiting for MetaMask and Ganache. Keep this tab open and do not submit again."
      : current?.warning,
    acknowledge: interrupted ? () => {
      sessionStorage.removeItem(storageKey(current.account));
      setRevision(value => value + 1);
    } : undefined,
  };
}
