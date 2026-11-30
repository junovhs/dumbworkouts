import { createClient, type Session } from "@supabase/supabase-js";

// Shared with No Ceremony. This publishable key is intended for browser use.
const PROJECT_URL = "https://fhedwkbaujiivemneefg.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_rxiiV2EZyf0yqFfkcrj7DQ_bcoaOpkQ";
const STATE_TABLE = "dumbworkouts_state";
const DATA_KEYS = new Set(["history", "plan", "planAnswers", "sets", "favs", "nope", "coverage", "rounds", "defaultRounds", "setOrder", "rest", "beeps", "sound", "coach"]);
const syncable = (key: string) => DATA_KEYS.has(key) || /^(custom|vidx):[a-zA-Z0-9]+$/.test(key);

type AccountStore = { prefix: string; save: (key: string, json: string) => void };
type Mode = "sign-in" | "sign-up" | "forgot" | "recovery" | "signed-in";

const app = window as Window & { workoutAccount?: Promise<AccountStore | null> };
if (!new URLSearchParams(location.search).has("demo")) app.workoutAccount = setupAccount();

async function setupAccount(): Promise<AccountStore | null> {
  const client = createClient(PROJECT_URL, PUBLISHABLE_KEY, {
    auth: { flowType: "pkce", storageKey: "dumbworkouts-auth" },
  });
  const dialog = document.querySelector<HTMLDialogElement>("#accountDialog")!;
  const form = document.querySelector<HTMLFormElement>("#accountForm")!;
  const button = document.querySelector<HTMLButtonElement>("#accountBtn")!;
  const status = document.querySelector<HTMLElement>("#accountStatus")!;
  const title = document.querySelector<HTMLElement>("#accountTitle")!;
  const redirectTo = new URL(location.pathname, location.origin).href;
  const recoveryKey = "dumbworkouts-recovery";
  let session: Session | null = null;
  let activeUser: string | undefined;
  let initialized = false;
  let mode: Mode = "sign-in";
  let busy = false;
  let syncFailed = false;
  let syncTimer: number;
  let syncing = false;
  const prefixFor = (id: string) => `workout:${id}:`;

  const field = (name: string, label: string, type: string, autocomplete: string) =>
    `<label class="setting"><span>${label}</span><input name="${name}" type="${type}" autocomplete="${autocomplete}" required></label>`;
  const action = (value: Mode, label: string) =>
    `<button type="button" class="hud-btn" data-mode="${value}">${label}</button>`;
  const submit = (label: string) => `<button type="submit" class="sheet-close">${label}</button>`;

  function render(current: Mode) {
    mode = current;
    status.textContent = "";
    const email = field("email", "Email", "email", "email");
    const password = field("password", "Password", "password", "current-password");
    const newPassword = field("password", "New password", "password", "new-password");
    const confirm = field("confirm", "Confirm password", "password", "new-password");
    switch (mode) {
      case "sign-in":
        title.textContent = "Sign in";
        form.innerHTML = email + password + submit("Sign in") + `<div class="setting">${action("sign-up", "Create account")}${action("forgot", "Forgot password?")}</div>`;
        break;
      case "sign-up":
        title.textContent = "Create account";
        form.innerHTML = email + newPassword + confirm + submit("Create account") + action("sign-in", "Back to sign in");
        break;
      case "forgot":
        title.textContent = "Reset password";
        form.innerHTML = email + submit("Send reset link") + action("sign-in", "Back to sign in");
        break;
      case "recovery":
        title.textContent = "Choose a new password";
        form.innerHTML = newPassword + confirm + submit("Update password");
        break;
      case "signed-in":
        title.textContent = "Your account";
        form.innerHTML = '<p id="accountEmail"></p>';
        form.querySelector("#accountEmail")!.textContent = session?.user.email ?? "";
        if (Object.keys(localStorage).some((key) => syncable(key)))
          form.insertAdjacentHTML("beforeend", '<button type="button" class="hud-btn" id="importWorkouts">Import workouts from this browser</button>');
        form.insertAdjacentHTML("beforeend", submit("Sign out"));
        if (syncFailed) status.textContent = "Sync is unavailable. Your changes are saved on this browser.";
        break;
    }
  }

  function open(current: Mode) {
    render(current);
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>("input, button")?.focus();
  }

  button.onclick = () => open(sessionStorage.getItem(recoveryKey) && session ? "recovery" : session ? "signed-in" : "sign-in");
  document.querySelector<HTMLButtonElement>("#accountClose")!.onclick = () => dialog.close();
  form.onclick = (event) => {
    if (busy) return;
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>("button");
    if (target?.dataset.mode) open(target.dataset.mode as Mode);
    if (target?.id === "importWorkouts") void importLocal();
  };

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    if ((mode === "sign-up" || mode === "recovery") && password !== data.get("confirm")) {
      status.textContent = "The passwords do not match.";
      return;
    }
    busy = true;
    const submitter = event.submitter as HTMLButtonElement;
    if (submitter) submitter.disabled = true;
    status.textContent = "";
    try {
      switch (mode) {
        case "sign-in": {
          const { error } = await client.auth.signInWithPassword({ email, password });
          if (error) throw error;
          break;
        }
        case "sign-up": {
          const { data: created, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
          if (error) throw error;
          if (!created.session) status.textContent = "Check your email to confirm your account.";
          break;
        }
        case "forgot": {
          const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
          if (error) throw error;
          status.textContent = "If an account exists for that email, a reset link is on its way.";
          break;
        }
        case "recovery": {
          const { error } = await client.auth.updateUser({ password });
          if (error) throw error;
          sessionStorage.removeItem(recoveryKey);
          render("signed-in");
          status.textContent = "Password updated.";
          break;
        }
        case "signed-in": {
          const { error } = await client.auth.signOut({ scope: "local" });
          if (error) throw error;
          break;
        }
      }
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "The account request failed. Please try again.";
    } finally {
      busy = false;
      if (submitter) submitter.disabled = false;
    }
  };

  async function pull(id: string) {
    const prefix = prefixFor(id);
    try {
      const { data, error } = await client.from(STATE_TABLE).select("key,value").eq("user_id", id)
        .abortSignal(AbortSignal.timeout(3500));
      if (error) throw error;
      for (const row of data) {
        if (syncable(row.key) && localStorage.getItem(prefix + "pending:" + row.key) === null)
          localStorage.setItem(prefix + row.key, JSON.stringify(row.value));
      }
      syncFailed = false;
    } catch {
      syncFailed = true;
    }
  }

  async function flush() {
    if (!activeUser || session?.user.id !== activeUser || syncing) return;
    const user_id = activeUser;
    const prefix = prefixFor(user_id);
    const pending = prefix + "pending:";
    const rows = Object.keys(localStorage).filter((key) => key.startsWith(pending)).flatMap((storageKey) => {
      const key = storageKey.slice(pending.length);
      const raw = localStorage.getItem(storageKey);
      return raw === null || !syncable(key) ? [] : [{ key, raw, storageKey, value: JSON.parse(raw) }];
    });
    if (!rows.length) return;
    syncing = true;
    try {
      const entries = rows.filter((row) => row.key !== "history");
      if (entries.length) {
        const { error } = await client.from(STATE_TABLE).upsert(entries.map(({ key, value }) => ({ user_id, key, value })))
          .abortSignal(AbortSignal.timeout(10000));
        if (error) throw error;
      }
      const history = rows.find((row) => row.key === "history");
      if (history) {
        const { error } = await client.rpc("dumbworkouts_merge_history", { account_id: user_id, incoming: history.value })
          .abortSignal(AbortSignal.timeout(10000));
        if (error) throw error;
      }
      for (const { storageKey, raw } of rows) {
        if (localStorage.getItem(storageKey) === raw) localStorage.removeItem(storageKey);
      }
      syncFailed = false;
    } catch {
      syncFailed = true;
    } finally {
      syncing = false;
      syncTimer = window.setTimeout(flush, syncFailed ? 10000 : 250);
    }
  }

  function save(key: string, json: string) {
    if (!activeUser || !syncable(key)) return;
    try {
      localStorage.setItem(prefixFor(activeUser) + "pending:" + key, json);
      window.clearTimeout(syncTimer);
      syncTimer = window.setTimeout(flush, 250);
    } catch {
      syncFailed = true;
    }
  }

  async function importLocal() {
    if (!activeUser || busy) return;
    busy = true;
    await pull(activeUser);
    if (syncFailed) {
      status.textContent = "Connect to the internet to import workouts.";
      busy = false;
      return;
    }
    const prefix = prefixFor(activeUser);
    for (const key of Object.keys(localStorage).filter(syncable)) {
      const local = localStorage.getItem(key);
      const existing = localStorage.getItem(prefix + key);
      if (local === null || (existing !== null && key !== "history")) continue;
      const value = key === "history" && existing !== null
        ? JSON.stringify([...new Map([...JSON.parse(local), ...JSON.parse(existing)].map((entry) => [entry.date, entry])).values()]
          .sort((a, b) => a.date.localeCompare(b.date)).slice(-500))
        : local;
      localStorage.setItem(prefix + key, value);
      save(key, value);
    }
    await flush();
    location.reload();
  }

  client.auth.onAuthStateChange((event, next) => {
    session = next;
    if (event === "PASSWORD_RECOVERY" && next) sessionStorage.setItem(recoveryKey, "1");
    if (event === "SIGNED_OUT") sessionStorage.removeItem(recoveryKey);
    if (!initialized) return;
    if (next?.user.id !== activeUser) {
      location.reload();
    } else if (event === "PASSWORD_RECOVERY") {
      open("recovery");
    }
  });

  const { data } = await client.auth.getSession();
  session = data.session;
  activeUser = session?.user.id;
  initialized = true;
  button.classList.remove("hidden");
  if (!activeUser) return null;
  if (sessionStorage.getItem(recoveryKey)) open("recovery");
  await pull(activeUser);
  window.addEventListener("online", () => void flush());
  window.addEventListener("focus", () => void flush());
  void flush();
  return { prefix: prefixFor(activeUser), save };
}
