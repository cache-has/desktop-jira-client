import { create } from "zustand";
import { load, type Store } from "@tauri-apps/plugin-store";
import { deleteToken } from "../lib/jira/client";

/** A connected Jira account. Secrets (the API token) live in the OS keychain,
 *  keyed by `id`; everything here is non-secret metadata persisted to disk. */
export interface Account {
  id: string; // local uuid + keychain key
  name: string; // user-facing label
  baseUrl: string; // https://your-domain.atlassian.net
  email: string;
  jiraAccountId?: string;
  displayName?: string;
  avatarUrl?: string;
  /** ISO date (yyyy-mm-dd) the API token expires, as recorded by the user.
   *  Atlassian tokens are opaque, so expiry cannot be derived automatically. */
  tokenExpiresAt?: string;
}

const STORE_FILE = "accounts.json";
let storePromise: Promise<Store> | null = null;
function getStore(): Promise<Store> {
  if (!storePromise)
    storePromise = load(STORE_FILE, { autoSave: false, defaults: {} });
  return storePromise;
}

async function persist(accounts: Account[], activeId: string | null): Promise<void> {
  const store = await getStore();
  await store.set("accounts", accounts);
  await store.set("activeId", activeId);
  await store.save();
}

interface AccountsState {
  accounts: Account[];
  activeId: string | null;
  loaded: boolean;
  /** Accounts whose last request returned 401 — token likely expired/revoked.
   *  Runtime-only; cleared when the token is updated. */
  authErrors: Record<string, boolean>;
  init: () => Promise<void>;
  addAccount: (account: Account) => Promise<void>;
  updateAccount: (id: string, patch: Partial<Account>) => Promise<void>;
  removeAccount: (id: string) => Promise<void>;
  setActive: (id: string | null) => Promise<void>;
  setAuthError: (id: string, value: boolean) => void;
}

export const useAccounts = create<AccountsState>((set, get) => ({
  accounts: [],
  activeId: null,
  loaded: false,
  authErrors: {},

  init: async () => {
    if (get().loaded) return;
    const store = await getStore();
    const accounts = (await store.get<Account[]>("accounts")) ?? [];
    const storedActive = (await store.get<string | null>("activeId")) ?? null;
    const activeId =
      storedActive && accounts.some((a) => a.id === storedActive)
        ? storedActive
        : (accounts[0]?.id ?? null);
    set({ accounts, activeId, loaded: true });
  },

  addAccount: async (account) => {
    const accounts = [...get().accounts, account];
    const activeId = get().activeId ?? account.id;
    set({ accounts, activeId });
    await persist(accounts, activeId);
  },

  updateAccount: async (id, patch) => {
    const accounts = get().accounts.map((a) =>
      a.id === id ? { ...a, ...patch } : a,
    );
    set({ accounts });
    await persist(accounts, get().activeId);
  },

  removeAccount: async (id) => {
    const accounts = get().accounts.filter((a) => a.id !== id);
    const activeId =
      get().activeId === id ? (accounts[0]?.id ?? null) : get().activeId;
    const authErrors = { ...get().authErrors };
    delete authErrors[id];
    set({ accounts, activeId, authErrors });
    await persist(accounts, activeId);
    await deleteToken(id).catch(() => undefined);
  },

  setActive: async (id) => {
    set({ activeId: id });
    await persist(get().accounts, id);
  },

  setAuthError: (id, value) => {
    const authErrors = { ...get().authErrors };
    if (value) authErrors[id] = true;
    else delete authErrors[id];
    set({ authErrors });
  },
}));

/** Hook returning the currently active account, or undefined. */
export function useActiveAccount(): Account | undefined {
  return useAccounts((s) => s.accounts.find((a) => a.id === s.activeId));
}
