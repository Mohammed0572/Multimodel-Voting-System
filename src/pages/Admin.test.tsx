import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Admin from "./Admin";
import voting from "../contracts/Voting.json";

const mockWeb3State = vi.hoisted(() => ({
  account: null as string | null,
  web3: null as any,
  contract: null as any,
  isLoading: false,
  error: null as string | null,
  electionId: "0xcontract",
  connectWallet: vi.fn(),
  deployElection: vi.fn(),
  refreshElection: vi.fn(),
  currentState: 0,
  candidateCount: 0,
  candidateVotes: 0,
}));

vi.mock("../context/Web3Context", () => ({
  useWeb3: () => mockWeb3State,
}));

vi.mock("../context/LanguageContext", () => ({
  useLanguage: () => ({
    t: (key: string) =>
      ({
        "admin.title": "System Administration",
        "admin.reg_candidate": "Register Candidate",
        "admin.cand_name": "Candidate Full Name",
        "admin.cand_party": "Political Party / Faction",
        "admin.add_btn": "Add to Official Record",
        "admin.schedule": "Election Schedule",
      })[key] || key,
  }),
}));

vi.mock("../context/AuthContext", () => ({
  API_BASE: "http://localhost:8000/api/v1",
}));

const renderAdmin = () =>
  render(
    <BrowserRouter>
      <Admin />
    </BrowserRouter>,
  );

describe("Admin election controls", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockWeb3State.account = null;
    mockWeb3State.web3 = null;
    mockWeb3State.electionId = "0xcontract";
    mockWeb3State.currentState = 0;
    mockWeb3State.candidateCount = 0;
    mockWeb3State.candidateVotes = 0;
    mockWeb3State.connectWallet.mockResolvedValue("0xOwner");
    mockWeb3State.deployElection.mockResolvedValue(
      "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd",
    );
    mockWeb3State.refreshElection.mockResolvedValue(undefined);
    mockWeb3State.contract = {
      owner: vi.fn().mockResolvedValue("0xOwner"),
      relayer: vi.fn().mockResolvedValue("0xRelayer"),
      getElectionState: vi.fn().mockImplementation(async () => ({
        toNumber: () => mockWeb3State.currentState,
      })),
      countCandidates: vi.fn().mockImplementation(async () => ({
        toString: () => String(mockWeb3State.candidateCount),
      })),
      getCountCandidates: vi.fn().mockImplementation(async () => ({
        toString: () => String(mockWeb3State.candidateCount),
      })),
      getCandidate: vi.fn().mockImplementation(async (id: number) => [
        { toString: () => String(id) },
        "Alice",
        "Independent",
        { toString: () => String(mockWeb3State.candidateVotes) },
      ]),
      addCandidate: vi.fn().mockImplementation(async () => {
        mockWeb3State.candidateCount += 1;
      }),
      startElection: vi.fn(),
      endElection: vi.fn().mockImplementation(async () => {
        mockWeb3State.currentState = 2;
        mockWeb3State.candidateVotes = 3;
      }),
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input);
        const data = url.endsWith("/admin/voters")
          ? { students: [] }
          : url.endsWith("/admin/election/activate")
            ? {
                name: "Next election",
                election_id: "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd",
                contract_address:
                  "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd",
              }
            : {
                name: "Demo election",
                election_id: "0xcontract",
                contract_address: "0xcontract",
              };
        return {
          ok: true,
          json: async () => data,
        } as Response;
      }),
    );
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  function setupDemo(queued: boolean) {
    vi.stubEnv("VITE_DEMO_GANACHE", "true");
    mockWeb3State.account = "0xOwner";
    mockWeb3State.currentState = 2;
    const api = fetch;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) !== "http://127.0.0.1:7545") return api(input, init);
      const requests = JSON.parse(String(init?.body));
      return Response.json(requests.map(({ id, method }: { id: number; method: string }) => ({
        id, jsonrpc: "2.0",
        result: method === "txpool_content"
          ? { pending: {}, queued: queued ? { "0xowner": { "24": { nonce: "0x18" } } } : {} }
          : method === "eth_chainId" ? "0x539" : "0x10",
      })));
    });
  }

  it("blocks another deployment after reload when Ganache has a nonce gap", async () => {
    setupDemo(true);
    renderAdmin();
    const create = await screen.findByRole("button", { name: "Create new election" });
    await waitFor(() => expect(create).toBeDisabled());
    expect(await screen.findByText(/nonce 24.*expects 16/i)).toBeVisible();
  });

  it("recovers a mined deployment after a reload without a second signature", async () => {
    setupDemo(false);
    const address = "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd";
    const relayer = "0x1111111111111111111111111111111111111111";
    mockWeb3State.contract.relayer.mockResolvedValue(relayer);
    mockWeb3State.web3 = { eth: {
      getBlock: async () => ({ transactions: [{
        hash: "0xdeployment", to: null, from: "0xowner",
        input: voting.bytecode + relayer.slice(2).padStart(64, "0"),
      }] }),
      getTransactionReceipt: async () => ({ status: true, contractAddress: address }),
    } };
    renderAdmin();
    const recover = await screen.findByRole("button", { name: "Activate deployed election" });
    expect(screen.getByText(address)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Create new election" })).toBeNull();
    fireEvent.click(recover);
    expect(await screen.findByText("New election created and active.")).toBeVisible();
    expect(mockWeb3State.deployElection).not.toHaveBeenCalled();
  });

  it("passes the local node's next nonce and guards a wallet prompt across refresh", async () => {
    setupDemo(false);
    mockWeb3State.web3 = { eth: {
      getBlock: async () => ({ transactions: [{
        to: "0xcontract", from: "0xowner", input: "0x59f78468",
      }] }),
    } };
    mockWeb3State.deployElection.mockImplementationOnce(() => new Promise(() => {}));
    const page = renderAdmin();
    const create = await screen.findByRole("button", { name: "Create new election" });
    await waitFor(() => expect(create).toBeEnabled());
    fireEvent.click(create);
    await waitFor(() => expect(mockWeb3State.deployElection).toHaveBeenCalledWith(
      "0xRelayer", "0xOwner", 16,
    ));
    page.unmount();
    renderAdmin();
    expect(await screen.findByRole("button", { name: "Create new election" })).toBeDisabled();
    expect(await screen.findByText(/check MetaMask Activity/i)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /I checked MetaMask/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Create new election" })).toBeEnabled());
    expect(mockWeb3State.deployElection).toHaveBeenCalledOnce();
  });

  it("requests MetaMask access when adding a candidate without a connected account", async () => {
    renderAdmin();

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Add to Official Record" }),
      ).toBeEnabled();
    });
    fireEvent.change(screen.getByLabelText("Candidate Full Name"), {
      target: { value: "Alice" },
    });
    fireEvent.change(screen.getByLabelText("Political Party / Faction"), {
      target: { value: "Independent" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Add to Official Record" }),
    );

    await waitFor(() => {
      expect(mockWeb3State.connectWallet).toHaveBeenCalledOnce();
      expect(mockWeb3State.contract.addCandidate).toHaveBeenCalledWith(
        "Alice",
        "Independent",
        { from: "0xOwner" },
      );
    });
  });

  it("explains the missing candidate and enables start after the list refreshes", async () => {
    mockWeb3State.account = "0xOwner";
    renderAdmin();
    await screen.findByDisplayValue("Demo election");
    const start = screen.getByRole("button", { name: "Start Election" });
    expect(start).toBeDisabled();
    expect(screen.getByText(/add at least one candidate/i)).toBeVisible();
    mockWeb3State.candidateCount = 1;
    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(start).toBeEnabled());
    mockWeb3State.currentState = 1;
    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(screen.getByRole("button", { name: "End Election" })).toBeEnabled());
  });

  it("confirms a saved name next to the controls and refreshes the shared election", async () => {
    renderAdmin();
    fireEvent.change(await screen.findByDisplayValue("Demo election"), { target: { value: "Test Election" } });
    fireEvent.click(screen.getByRole("button", { name: "Save election name" }));
    const message = await screen.findByText(/Election name saved/);
    expect(message.closest('[role="status"]')).toBeTruthy();
    expect(mockWeb3State.refreshElection).toHaveBeenCalled();
  });

  it("refreshes the ended state and results after ending an election", async () => {
    mockWeb3State.account = "0xOwner";
    mockWeb3State.currentState = 1;
    mockWeb3State.candidateCount = 1;
    renderAdmin();

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "End Election" }),
      ).toBeEnabled();
    });
    fireEvent.click(screen.getByRole("button", { name: "End Election" }));

    await waitFor(() => {
      expect(mockWeb3State.contract.endElection).toHaveBeenCalledWith({
        from: "0xOwner",
      });
      expect(screen.getByText("Election ended successfully!")).toBeInTheDocument();
      expect(screen.getByText("Election winner:")).toBeInTheDocument();
      expect(screen.getByText("3")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Create new election" }),
      ).toBeInTheDocument();
    });
  });

  it("creates and activates a new election without retaining prior results", async () => {
    mockWeb3State.account = "0xOwner";
    mockWeb3State.currentState = 2;
    mockWeb3State.candidateCount = 1;
    renderAdmin();

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Create new election" }),
      ).toBeEnabled();
    });
    fireEvent.change(screen.getByLabelText("New election name"), {
      target: { value: "Next election" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create new election" }));

    await waitFor(() => {
      expect(mockWeb3State.deployElection).toHaveBeenCalledWith(
        "0xRelayer",
        "0xOwner",
      );
      expect(mockWeb3State.refreshElection).toHaveBeenCalledOnce();
      expect(screen.getByText("New election created and active.")).toBeInTheDocument();
      expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    });

    const activationRequest = vi.mocked(fetch).mock.calls.find(([input]) =>
      String(input).endsWith("/admin/election/activate"),
    );
    expect(activationRequest).toBeDefined();
    expect(JSON.parse(String(activationRequest?.[1]?.body))).toEqual({
      contract_address: "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd",
      owner_address: "0xOwner",
      name: "Next election",
    });
  });
});
