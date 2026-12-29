import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
import { test } from "node:test";
import ts from "typescript";
import { createStore } from "zustand/vanilla";
import { createJSONStorage, persist } from "zustand/middleware";

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "..");
const create = (initializer) => createStore(initializer);
const storage = () => {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  };
};

// Compile the actual source in isolation, substituting only browser/service
// boundaries. No network, real account, or additional test dependency needed.
function sourceLoader(mocks = {}, globals = {}) {
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const loaded = { exports: {} };
    cache.set(file, loaded);
    const code = ts.transpileModule(readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
      fileName: file,
    }).outputText;
    vm.runInNewContext(code, {
      module: loaded, exports: loaded.exports, console, Date, crypto: webcrypto, TextEncoder, TextDecoder, btoa, atob,
      setTimeout, clearTimeout, localStorage: storage(), ...globals,
      require: (name) => {
        if (Object.hasOwn(mocks, name)) return mocks[name];
        if (name.startsWith(".") || name.startsWith("@/")) {
          const base = name.startsWith("@/")
            ? path.join(root, "src", name.slice(2))
            : path.resolve(path.dirname(file), name);
          const target = [base, `${base}.ts`, `${base}.tsx`].find(existsSync);
          return load(target);
        }
        return require(name);
      },
    }, { filename: file });
    return loaded.exports;
  }
  return (file) => load(path.join(root, file));
}

function syncFixture({ family = true, clientReady, localStorage = storage(), inbox = family ? [{ id: "family-task", title: "Family task" }] : [], toast = () => {} } = {}) {
  let effect, auth;
  let session = { user: { id: "user", email: "test@example.com" } };
  let pulls = 0, claims = 0, pushes = 0;
  const uploads = [], acknowledgements = [];
  const remote = new Map();
  let pull = async (uid) => remote.get(uid) ?? null;
  let acknowledge = async () => {};
  let beforePush = async () => {};
  const timers = new Map();
  const channels = new Map();
  const sb = {
    auth: {
      getSession: async () => ({ data: { session } }),
      onAuthStateChange: (fn) => {
        auth = fn;
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
    channel: (name) => {
      const listeners = new Map();
      channels.set(name, listeners);
      const channel = {
        on: (_event, filter, fn) => { listeners.set(filter.table, fn); return channel; },
        subscribe: () => channel,
      };
      return channel;
    },
    removeChannel() {},
  };
  const mocks = {
    react: { useEffect: (fn) => { effect = fn; } },
    zustand: { create },
    "zustand/middleware": {
      persist: (initializer, options) => persist(initializer, {
        ...options, storage: createJSONStorage(() => localStorage),
      }),
    },
    "@/lib/push": { refreshPushSubscription: async () => {} },
    "@/components/ui/toast": { toast },
  };
  const load = sourceLoader(mocks, {
    localStorage,
    setTimeout: (fn, delay) => { const id = Symbol(); timers.set(id, { fn, delay }); return id; },
    clearTimeout: (id) => timers.delete(id),
  });
  const cloud = load("src/lib/cloud.ts");
  const crypto = load("src/lib/crypto.ts");
  const { useEmber } = load("src/lib/store.ts");
  mocks["@/lib/cloud"] = {
    ...cloud, supabase: async () => { if (clientReady) await clientReady; return sb; }, cloudConfigured: () => true,
    deviceId: () => "device",
    pullCloud: async (uid) => { pulls++; return pull(uid); },
    pushCloud: async (uid, data, previous, isCurrent, expectedOwner = uid) => {
      await beforePush(uid);
      if (!isCurrent() || localStorage.getItem(cloud.SYNC_OWNER_KEY) !== expectedOwner) return null;
      if ((remote.get(uid)?.updated_at ?? null) !== previous) return null;
      pushes++;
      uploads.push({ uid, data, previous });
      const updated_at = new Date(Math.max(
        Date.UTC(2026, 10, 2, 12, 0, pushes),
        previous ? Date.parse(previous) + 1 : 0,
      )).toISOString();
      remote.set(uid, { data, updated_at, device_id: "device" });
      return updated_at;
    },
    readInboxTasks: async () => { claims++; return inbox; },
    acknowledgeInboxTasks: async (_uid, ids) => {
      acknowledgements.push(ids);
      await acknowledge(ids);
      inbox = inbox.filter((row) => !ids.includes(row.id));
    },
    reconcileSharedTasks: async () => {},
  };
  const api = load("src/hooks/useCloudSync.ts");
  api.CloudSyncEngine();
  return {
    api, cloud, crypto, localStorage, uploads, acknowledgements, useEmber,
    get state() { return useEmber.getState(); },
    setup: () => effect(),
    setPull: (fn) => { pull = fn ?? (async (uid) => remote.get(uid) ?? null); },
    setAcknowledge: (fn) => { acknowledge = fn; },
    setBeforePush: (fn) => { beforePush = fn; },
    change: () => useEmber.getState().addTask({ title: "Local edit" }),
    signIn: (id) => { session = { user: { id } }; auth("SIGNED_IN", session); },
    signOut: () => { session = null; auth("SIGNED_OUT", null); },
    setRemote: (uid, row) => remote.set(uid, row),
    emitRemote(uid, row) {
      remote.set(uid, row);
      channels.get(`os_state_${uid}`).get("os_state")({ new: row });
    },
    counters: () => ({ pulls, claims, pushes }),
    async run(delay) {
      for (let i = 0; i < 20; i++) await Promise.resolve();
      for (const [id, timer] of [...timers]) {
        if (timer.delay === delay) { timers.delete(id); await timer.fn(); }
      }
      for (let i = 0; i < 20; i++) await Promise.resolve();
    },
  };
}

test("cloud sync survives Strict Mode effect setup/cleanup/setup", async () => {
  const f = syncFixture();
  f.setup()();
  const cleanup = f.setup();
  await f.run(0);
  assert.equal(f.api.useCloudStatus.getState().signedIn, true);
  assert.equal(f.counters().pulls, 1);
  cleanup();
});

test("signing out cancels an already scheduled upload", async () => {
  const f = syncFixture();
  const cleanup = f.setup();
  await f.run(0);
  f.change();
  const before = f.counters().pushes;
  f.signOut();
  await f.run(2500);
  assert.equal(f.counters().pushes, before);
  cleanup();
});

test("the initial cloud pull completes before family tasks are claimed", async () => {
  const f = syncFixture();
  let resolvePull;
  f.setPull(() => new Promise((resolve) => { resolvePull = resolve; }));
  const cleanup = f.setup();
  await f.run(0);
  assert.equal(f.counters().claims, 0);
  const row = remoteRow({ tasks: [{ id: "remote", title: "Remote task" }] }, "2026-11-02T10:00:00Z");
  f.setRemote("user", row);
  resolvePull(row);
  await f.run(0);
  assert.equal(f.state.tasks.length, 2);
  assert.equal(f.state.tasks[0].sharedId, "family-task");
  // A real edit immediately after a pull must still upload.
  const before = f.counters().pushes;
  f.setPull();
  f.change();
  await f.run(2500);
  assert.equal(f.counters().pushes, before + 1);
  cleanup();
});

test("nothing is uploaded before the first pull settles; changes made meanwhile follow it", async () => {
  const f = syncFixture();
  f.localStorage.setItem(f.cloud.SYNC_OWNER_KEY, "user");
  let resolvePull;
  f.setPull(() => new Promise((resolve) => { resolvePull = resolve; }));
  const cleanup = f.setup();
  await f.run(0);
  // something changes locally while the pull is still on its way
  f.change();
  await f.run(2500);
  assert.equal(f.counters().pushes, 0, "no upload ahead of the pull");
  resolvePull(null);
  await f.run(0);
  assert.ok(f.uploads[0].data.tasks.some((task) => task.title === "Local edit"));
  const afterPull = f.counters().pushes;
  f.setPull();
  await f.run(2500);
  assert.equal(f.counters().pushes, afterPull + 1, "the held-back change goes up once the pull has settled");
  cleanup();
});

test("a pull finishing after sign-out cannot replace local data or claim tasks", async () => {
  const f = syncFixture();
  let resolvePull;
  f.setPull(() => new Promise((resolve) => { resolvePull = resolve; }));
  const cleanup = f.setup();
  await f.run(0);
  f.signOut();
  resolvePull({ updated_at: "2026-11-02T10:00:00Z", data: { tasks: [{ title: "Stale task" }] } });
  await f.run(0);
  assert.equal(f.state.tasks.length, 0);
  assert.equal(f.counters().claims, 0);
  cleanup();
});

const remoteRow = (data, updated_at = "2026-11-02T12:01:00Z") => ({
  data, updated_at, device_id: "other-device",
});

test("pending edits merge with realtime data before upload, including identifiable deletions", async () => {
  const f = syncFixture({ family: false });
  const base = [
    { id: "edited", title: "Original", updatedAt: "2026-11-02T10:00:00Z" },
    { id: "remote-wins", title: "Original", updatedAt: "2026-11-02T10:00:00Z" },
    { id: "remote-deleted", title: "Delete on remote" },
    { id: "local-deleted", title: "Delete locally" },
  ];
  f.setRemote("user", remoteRow({ ...f.cloud.emptyCloudData(), tasks: base }, "2026-11-02T11:00:00Z"));
  const cleanup = f.setup();
  await f.run(0);
  f.useEmber.setState({
    tasks: [
      { ...base[0], title: "Local edit", updatedAt: "2026-11-02T11:30:00Z" },
      { ...base[1], title: "Older edit", updatedAt: "2026-11-02T11:30:00Z" },
      base[2],
      { id: "local-only", title: "Local addition" },
    ],
  });
  f.emitRemote("user", remoteRow({ ...f.cloud.emptyCloudData(), tasks: [
    base[0],
    { ...base[1], title: "Newer edit", updatedAt: "2026-11-02T11:45:00Z" },
    { title: base[3].title, id: base[3].id },
    { id: "remote-only", title: "Remote addition" },
  ] }));
  const titles = ["Local edit", "Local addition", "Newer edit", "Remote addition"].sort();
  assert.deepEqual(Array.from(f.state.tasks, (task) => task.title).sort(), titles);
  assert.equal(f.uploads.length, 0);
  await f.run(2500);
  assert.equal(f.uploads[0].previous, "2026-11-02T12:01:00Z");
  assert.deepEqual(Array.from(f.uploads[0].data.tasks, (task) => task.title).sort(), titles);
  cleanup();
});

test("concurrent vault edits keep the local ciphertext active and queue each remote copy", async () => {
  const f = syncFixture({ family: false });
  const { queueVaultConflict } = sourceLoader({}, { localStorage: f.localStorage })("src/lib/vaultConflicts.ts");
  const base = { ...f.cloud.emptyCloudData(), vaultBlob: "base ciphertext" };
  f.setRemote("user", remoteRow(base, "2026-11-02T11:00:00Z"));
  const cleanup = f.setup();
  await f.run(0);
  const local = f.crypto.saveVaultBlob({ salt: "salt", iv: "iv", data: "local ciphertext" }, base.vaultBlob);
  const conflictKey = 'ember-vault-conflicts:"user"';

  f.emitRemote("user", remoteRow(base));
  assert.equal(f.localStorage.getItem(conflictKey), null, "an unchanged remote vault is not a conflict");
  f.emitRemote("user", remoteRow({ ...base, vaultBlob: "first remote ciphertext" }, "2026-11-02T12:02:00Z"));
  f.emitRemote("user", remoteRow({ ...base, vaultBlob: "second remote ciphertext" }, "2026-11-02T12:03:00Z"));
  queueVaultConflict("second remote ciphertext");
  assert.equal(f.crypto.readVaultBlob(), local);
  assert.deepEqual(JSON.parse(f.localStorage.getItem(conflictKey)), ["second remote ciphertext", "first remote ciphertext"]);

  await f.run(2500);
  assert.deepEqual(Object.keys(f.uploads.at(-1).data).sort(), Object.keys(base).sort());
  assert.equal(f.uploads.at(-1).data.vaultBlob, local);
  cleanup();
});

test("pending data is retained across an engine restart when deletions are ambiguous", async () => {
  const f = syncFixture({ family: false });
  const cleanup = f.setup();
  await f.run(0);
  f.change();
  cleanup();
  f.setRemote("user", remoteRow({ ...f.cloud.emptyCloudData(), tasks: [{ id: "remote", title: "Remote" }] }));
  const secondCleanup = f.setup();
  await f.run(0);
  assert.deepEqual(Array.from(f.state.tasks, (task) => task.title).sort(), ["Local edit", "Remote"]);
  secondCleanup();
});

test("a device synced before the account marker keeps syncing with its account without asking", async () => {
  const f = syncFixture({ family: false });
  // synced with this account by an older build: a last-sync stamp, no owner marker
  f.localStorage.setItem(f.cloud.LAST_SYNC_KEY, "2026-11-02T10:00:00Z");
  f.useEmber.setState({ tasks: [{ id: "local", title: "Made on this device" }] });
  f.setRemote("user", remoteRow({ ...f.cloud.emptyCloudData(), tasks: [{ id: "remote", title: "Made elsewhere" }] }, "2026-11-02T11:00:00Z"));
  const cleanup = f.setup();
  await f.run(0);
  assert.equal(f.api.useCloudStatus.getState().accountChoice, null, "no account question for the same account");
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_OWNER_KEY), "user");
  // nothing pending here, so the newer cloud state applies, as it always did
  assert.deepEqual(Array.from(f.state.tasks, (task) => task.title), ["Made elsewhere"]);
  cleanup();
});

test("a last-sync stamp alone does not hand this device's data to an empty account", async () => {
  const f = syncFixture({ family: false });
  // an older build synced with some account whose session then expired
  f.localStorage.setItem(f.cloud.LAST_SYNC_KEY, "2026-11-02T10:00:00Z");
  f.useEmber.setState({ tasks: [{ id: "local", title: "Someone else's task" }] });
  const cleanup = f.setup();
  await f.run(0);
  await f.run(2500);
  assert.equal(f.uploads.length, 0, "nothing uploaded to the empty account");
  assert.equal(f.api.useCloudStatus.getState().accountChoice?.kind, "foreign-local-data");
  cleanup();
});

for (const decision of ["keepLocalData", "startFresh"]) {
  test(`an empty foreign account does nothing until ${decision} is chosen`, async () => {
    const f = syncFixture({ family: false });
    const cleanup = f.setup();
    await f.run(0);
    f.change();
    f.crypto.saveVaultBlob({ salt: "salt", iv: "iv", data: "ciphertext" }, null);
    await f.run(2500);
    f.signOut();
    f.signIn("other");
    await f.run(0);
    await f.api.cloudSyncNow();
    await f.run(2500);
    assert.equal(f.uploads.filter((upload) => upload.uid === "other").length, 0);
    assert.equal(f.api.useCloudStatus.getState().accountChoice.kind, "foreign-local-data");
    assert.equal(f.api.useCloudStatus.getState().accountChoice.previousAccountId, "user");
    await f.api[decision]();
    const adopted = decision === "keepLocalData";
    const { data } = f.uploads.find((upload) => upload.uid === "other");
    assert.equal(data.tasks.length, adopted ? 1 : 0);
    assert.equal(data.vaultBlob, adopted ? f.crypto.readVaultBlob() : null);
    if (adopted) assert.match(data.vaultBlob, /ciphertext/);
    else assert.equal(f.crypto.readVaultBlob(), null);
    assert.equal(f.localStorage.getItem(f.cloud.SYNC_OWNER_KEY), "other");
    assert.equal(f.api.useCloudStatus.getState().accountChoice, null);
    cleanup();
  });
}

test("adopting local data cannot overwrite an account populated after the pull", async () => {
  const f = syncFixture({ family: false });
  const cleanup = f.setup();
  await f.run(0);
  f.change();
  await f.run(2500);
  f.signIn("other");
  await f.run(0);
  f.setBeforePush(async (uid) => {
    f.setRemote(uid, remoteRow({ ...f.cloud.emptyCloudData(), tasks: [{ id: "existing", title: "Existing cloud data" }] }));
  });
  await f.api.keepLocalData();
  await f.run(2500);
  assert.equal(f.uploads.some((upload) => upload.uid === "other"), false);
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_OWNER_KEY), "user");
  assert.equal(f.api.useCloudStatus.getState().accountChoice.hasCloudData, true);
  assert.equal(f.state.tasks[0].title, "Local edit");
  cleanup();
});

test("switching to an existing cloud account loads its data and clears any foreign vault", async () => {
  const f = syncFixture({ family: false });
  const cleanup = f.setup();
  await f.run(0);
  f.change();
  f.crypto.saveVaultBlob({ salt: "salt", iv: "iv", data: "ciphertext" }, null);
  await f.run(2500);
  const olderData = f.cloud.emptyCloudData();
  delete olderData.vaultBlob;
  f.setRemote("other", remoteRow({ ...olderData, tasks: [{ id: "other", title: "Other account" }] }));
  f.signIn("other");
  await f.run(0);
  await f.run(2500);
  assert.deepEqual(Array.from(f.state.tasks, (task) => task.title), ["Other account"]);
  assert.equal(f.crypto.readVaultBlob(), null);
  assert.equal(f.uploads.some((upload) => upload.uid === "other"), false);
  cleanup();
});

test("legacy unowned ciphertext requires a choice before uploading to an empty account", async () => {
  const f = syncFixture({ family: false });
  f.crypto.saveVaultBlob({ salt: "salt", iv: "iv", data: "legacy-ciphertext" }, null);
  const cleanup = f.setup();
  await f.run(0);
  assert.equal(f.uploads.length, 0);
  assert.equal(f.api.useCloudStatus.getState().accountChoice.previousAccountId, null);
  cleanup();
});

test("the v2 migration preserves same-name records in every affected collection", () => {
  const localStorage = storage();
  localStorage.setItem("ember-os", JSON.stringify({ version: 1, state: {
    seeded: true,
    tasks: [{ id: "my-task", title: "Renew passport" }],
    events: [{ id: "my-event", title: "Team standup" }],
    notes: [{ id: "my-note", title: "Lisbon trip planning" }],
    folders: [{ id: "my-folder", name: "Ideas" }],
    habits: [{ id: "my-habit", name: "Morning run" }],
    goals: [{ id: "my-goal", title: "Run a half marathon" }],
    txns: [{ id: "my-txn", note: "Weekly groceries" }],
    subs: [{ id: "my-sub", name: "Spotify" }],
    mails: [{ id: "my-mail", subject: "Climbing Saturday?" }],
  } }));
  const f = syncFixture({ localStorage });
  assert.equal(f.state.seeded, false);
  for (const [collection, id] of Object.entries({
    tasks: "my-task", events: "my-event", notes: "my-note", folders: "my-folder", habits: "my-habit",
    goals: "my-goal", txns: "my-txn", subs: "my-sub", mails: "my-mail",
  })) assert.equal(f.state[collection][0].id, id);
});

function vaultFixture({ realCrypto = false } = {}) {
  const localStorage = storage();
  const toasts = [];
  let slots, cursor;
  let encrypt = async () => ({ salt: "salt", iv: "iv", data: "new-ciphertext" });
  const mocks = {
    react: {
      useState(initial) {
        const index = cursor++;
        const state = slots;
        if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
        return [state[index], (value) => { state[index] = value; }];
      },
    },
    "framer-motion": { motion: { div: "div" }, AnimatePresence: "div" },
    "@/lib/motion": { SHAKE: {}, SPRING: {}, tile: {}, withFade: () => ({}) },
    "@/lib/i18n": { useT: () => (key) => key },
    "@/components/vault/MediaGallery": { MediaGallery: "gallery" },
    "@/components/ui/Button": { Button: "button" },
    "@/components/ui/Modal": { Modal: "modal" },
    "@/components/ui/inputs": { Input: "input", Label: "label", Select: "select" },
    "@/components/ui/misc": { EmptyState: "empty", PageHeader: "header" },
    "@/components/ui/toast": { toast: (key) => { toasts.push(key); } },
  };
  const load = sourceLoader(mocks, { localStorage, window: {} });
  const crypto = load("src/lib/crypto.ts");
  if (realCrypto) encrypt = crypto.encryptVault;
  mocks["@/lib/crypto"] = {
    ...crypto, encryptVault: (...args) => encrypt(...args),
    decryptVault: realCrypto ? crypto.decryptVault : async () => "[]",
    deriveMediaKey: async () => ({}),
  };
  const { default: VaultPage } = load("src/app/vault/page.tsx");
  const states = new Map();
  const render = (component, props) => {
    if (!states.has(component)) states.set(component, []);
    slots = states.get(component);
    cursor = 0;
    return component(props);
  };
  function* walk(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const child of node) yield* walk(child);
    } else {
      yield node;
      yield* walk(node.props.children);
    }
  }
  const find = (tree, predicate) => [...walk(tree)].find(predicate)?.props;
  const button = (tree, label) => find(tree, (node) => node.type === "button" && node.props.children === label);
  const input = (tree, placeholder) => find(tree, (node) => node.type === "input" && node.props.placeholder === placeholder);
  const gate = () => {
    const node = [...walk(render(VaultPage))].find((element) => element.type.name === "Gate");
    return render(node.type, node.props);
  };
  const addEntry = () => {
    const node = [...walk(render(VaultPage))].find((element) => element.type.name === "AddEntry");
    return render(node.type, node.props);
  };
  return {
    crypto, toasts, localStorage, gate, addEntry, button, input, load,
    page: () => render(VaultPage), find,
    setEncrypt: (fn) => { encrypt = fn; },
  };
}

test("unlock merges queued vault entries by ID, saves through the vault listener and clears the copies", async () => {
  const f = vaultFixture({ realCrypto: true });
  const { queueVaultConflict } = f.load("src/lib/vaultConflicts.ts");
  const pass = "local passphrase";
  const entry = (id, secret) => ({ id, title: id, secret, category: "notes" });
  const local = [entry("shared", "local edit"), entry("local", "local only")];
  const remote = [entry("shared", "remote edit"), entry("remote", "remote only")];
  f.crypto.saveVaultBlob(await f.crypto.encryptVault(pass, JSON.stringify(local)), null);
  queueVaultConflict(JSON.stringify(await f.crypto.encryptVault(pass, JSON.stringify(remote))));
  const saved = [];
  const unsubscribe = f.crypto.subscribeToVaultWrites(() => saved.push(f.crypto.readVaultBlob()));

  f.input(f.gate(), "vault.masterPass").onChange({ target: { value: pass } });
  await f.button(f.gate(), "vault.unlock").onClick();
  unsubscribe();

  assert.deepEqual(f.toasts, ["vault.mergedConflict"]);
  assert.deepEqual(saved, [f.crypto.readVaultBlob()]);
  assert.deepEqual(JSON.parse(await f.crypto.decryptVault(pass, JSON.parse(saved[0]))), [...local, remote[1]]);
  assert.equal(f.localStorage.getItem("ember-vault-conflicts:null"), null);
  assert.ok(f.addEntry(), "the vault is unlocked");
});

test("unlock keeps pending copies with a different passphrase or cloud owner", async () => {
  const f = vaultFixture({ realCrypto: true });
  const { queueVaultConflict } = f.load("src/lib/vaultConflicts.ts");
  const pass = "local passphrase";
  const original = f.crypto.saveVaultBlob(await f.crypto.encryptVault(pass, "[]"), null);
  const otherPass = JSON.stringify(await f.crypto.encryptVault("other passphrase", "[]"));
  const otherOwner = JSON.stringify(await f.crypto.encryptVault(pass, "[]"));
  f.localStorage.setItem("ember-cloud-owner", "other");
  queueVaultConflict(otherOwner);
  f.localStorage.setItem("ember-cloud-owner", "user");
  queueVaultConflict(otherPass);

  f.input(f.gate(), "vault.masterPass").onChange({ target: { value: pass } });
  await f.button(f.gate(), "vault.unlock").onClick();

  assert.deepEqual(f.toasts, ["vault.unlocked"]);
  assert.equal(f.crypto.readVaultBlob(), original);
  assert.deepEqual(JSON.parse(f.localStorage.getItem('ember-vault-conflicts:"user"')), [otherPass]);
  assert.deepEqual(JSON.parse(f.localStorage.getItem('ember-vault-conflicts:"other"')), [otherOwner]);
  assert.ok(f.addEntry(), "the vault is unlocked");
});

test("the create form switches to unlock if cloud ciphertext arrives during encryption", async () => {
  const f = vaultFixture();
  f.input(f.gate(), "vault.masterPass").onChange({ target: { value: "passphrase" } });
  f.input(f.gate(), "vault.repeatPass").onChange({ target: { value: "passphrase" } });
  let finishEncrypt, signalEncrypt;
  const started = new Promise((resolve) => { signalEncrypt = resolve; });
  f.setEncrypt(() => new Promise((resolve) => {
    finishEncrypt = resolve;
    signalEncrypt();
  }));
  const creating = f.button(f.gate(), "vault.createVault").onClick();
  await started;
  f.localStorage.setItem(f.crypto.VAULT_STORAGE_KEY, "cloud ciphertext");
  finishEncrypt({ salt: "salt", iv: "iv", data: "local-ciphertext" });
  await creating;
  assert.equal(f.crypto.readVaultBlob(), "cloud ciphertext");
  assert.ok(f.button(f.gate(), "vault.unlock"));
  assert.ok(!f.toasts.includes("vault.createdRemember"));
});

test("a vault opened before a cloud replacement cannot save entries over it", async () => {
  const f = vaultFixture();
  f.crypto.saveVaultBlob({ salt: "salt", iv: "iv", data: "initial" }, null);
  f.input(f.gate(), "vault.masterPass").onChange({ target: { value: "passphrase" } });
  await f.button(f.gate(), "vault.unlock").onClick();
  f.input(f.addEntry(), "vault.titlePh").onChange({ target: { value: "Stale entry" } });
  f.input(f.addEntry(), "vault.secretPh").onChange({ target: { value: "secret" } });
  f.localStorage.setItem(f.crypto.VAULT_STORAGE_KEY, "cloud replacement");
  await f.button(f.addEntry(), "vault.encryptSave").onClick();
  assert.equal(f.crypto.readVaultBlob(), "cloud replacement");
  assert.ok(f.button(f.gate(), "vault.unlock"));
  assert.ok(!f.toasts.includes("vault.entrySaved"));
});

test("large vault payloads can be encrypted and decrypted", async () => {
  const crypto = sourceLoader()("src/lib/crypto.ts");
  const plaintext = JSON.stringify([{ secret: "ä🔐 data ".repeat(40_000) }]);
  const blob = await crypto.encryptVault("passphrase", plaintext);
  assert.equal(await crypto.decryptVault("passphrase", blob), plaintext);
});

test("failed entry encryption keeps the form inputs and success waits for a completed save", async () => {
  const f = vaultFixture();
  const original = f.crypto.saveVaultBlob({ salt: "salt", iv: "iv", data: "initial" }, null);
  f.input(f.gate(), "vault.masterPass").onChange({ target: { value: "passphrase" } });
  await f.button(f.gate(), "vault.unlock").onClick();

  f.input(f.addEntry(), "vault.titlePh").onChange({ target: { value: "My title" } });
  f.input(f.addEntry(), "vault.secretPh").onChange({ target: { value: "My secret" } });
  f.setEncrypt(async () => { throw new Error("encryption failed"); });
  await f.button(f.addEntry(), "vault.encryptSave").onClick();
  assert.equal(f.input(f.addEntry(), "vault.titlePh").value, "My title");
  assert.equal(f.input(f.addEntry(), "vault.secretPh").value, "My secret");
  assert.equal(f.crypto.readVaultBlob(), original);
  assert.ok(f.toasts.includes("vault.saveFailed"));
  assert.ok(!f.toasts.includes("vault.entrySaved"));

  let finishEncrypt;
  f.setEncrypt(() => new Promise((resolve) => { finishEncrypt = resolve; }));
  const saving = f.button(f.addEntry(), "vault.encryptSave").onClick();
  assert.ok(!f.toasts.includes("vault.entrySaved"));
  finishEncrypt({ salt: "salt", iv: "iv", data: "saved" });
  await saving;
  assert.ok(f.toasts.includes("vault.entrySaved"));
  assert.equal(f.input(f.addEntry(), "vault.secretPh").value, "");
});

test("vault-only writes schedule a cloud upload with the encrypted blob", async () => {
  const f = syncFixture({ family: false });
  const cleanup = f.setup();
  await f.run(0);
  const before = f.uploads.length;
  const saved = f.crypto.saveVaultBlob({ salt: "salt", iv: "iv", data: "ciphertext" }, null);
  assert.equal(f.uploads.length, before);
  await f.run(2500);
  assert.equal(f.uploads.length, before + 1);
  assert.equal(f.uploads.at(-1).data.vaultBlob, saved);
  cleanup();
});

test("inbox acknowledgement waits for durable storage and retry is idempotent after restart", async () => {
  const localStorage = storage();
  const write = localStorage.setItem;
  let failWrite = false;
  localStorage.setItem = (key, value) => {
    if (key === "ember-os" && failWrite) throw new Error("storage full");
    write(key, value);
  };
  const f = syncFixture({ localStorage });
  failWrite = true;
  let savedAtAck;
  f.setAcknowledge(async () => {
    savedAtAck = JSON.parse(localStorage.getItem("ember-os")).state;
    throw new Error("tab closes before acknowledgement finishes");
  });
  const cleanup = f.setup();
  await f.run(0);
  assert.equal(f.acknowledgements.length, 0);
  failWrite = false;
  await f.api.cloudSyncNow();
  assert.equal(savedAtAck.tasks[0].sharedId, "family-task");
  assert.equal(savedAtAck.importedInboxIds["family-task"], true);
  cleanup();

  const reopened = syncFixture({ localStorage });
  const reopenCleanup = reopened.setup();
  await reopened.run(0);
  assert.equal(reopened.acknowledgements.length, 1);
  assert.equal(reopened.state.tasks.filter((task) => task.sharedId === "family-task").length, 1);
  reopenCleanup();
});

for (const method of ["updateTask", "moveTask"]) {
  test(`${method}: recurring successors do not reopen the family's submitted task`, () => {
    const load = sourceLoader({
      zustand: { create },
      "zustand/middleware": { persist: (initializer) => initializer },
    });
    const { useEmber } = load("src/lib/store.ts");
    useEmber.getState().addTask({
      title: "Recurring family task", sharedId: "submission", due: "2026-11-02",
      repeat: { freq: "daily", interval: 1 },
    });
    const original = useEmber.getState().tasks[0];
    if (method === "updateTask") useEmber.getState().updateTask(original.id, { status: "done" });
    else useEmber.getState().moveTask(original.id, "done");
    const tasks = useEmber.getState().tasks;
    assert.equal(tasks.length, 2);
    assert.equal(tasks.find((t) => t.status === "done").sharedId, "submission");
    assert.equal(tasks.find((t) => t.status === "todo").sharedId, undefined);
    assert.equal(tasks.find((t) => t.status === "todo").due, "2026-11-03");
  });
}

test("cloud vault deletion propagates, while older snapshots without a vault field preserve it", () => {
  const localStorage = storage();
  const load = sourceLoader({
    "./store": { useEmber: { getState: () => ({ applyCloudState() {} }) } },
    "./crypto": { VAULT_STORAGE_KEY: "vault" },
  }, { localStorage });
  const { applyCloudData } = load("src/lib/cloud.ts");
  localStorage.setItem("vault", "encrypted");
  applyCloudData({});
  assert.equal(localStorage.getItem("vault"), "encrypted");
  applyCloudData({ vaultBlob: null });
  assert.equal(localStorage.getItem("vault"), null);
  applyCloudData({ vaultBlob: "new-encrypted" });
  assert.equal(localStorage.getItem("vault"), "new-encrypted");
});

test("report topics count completed reports and suppress related suggestions", () => {
  const core = sourceLoader()("src/lib/reports/core.js");
  const rows = [{ status: "completed", topics: ["Online-Banking"] }, { status: "open", topics: ["Sparbuch"] }];
  assert.equal(core.topicIndex(rows).length, 1);
  assert.equal(core.unusedTopics(rows).some(t => t.name === "Onlinebanking"), false);
  assert.equal(core.unusedTopics(rows).some(t => t.name === "pushTAN"), false);
  assert.equal(core.unusedTopics(rows).some(t => t.name === "Sparbuch"), true);
});

test("report import validates dates and reads German CSV", () => {
  const core = sourceLoader()("src/lib/reports/core.js");
  const rows = core.parseCSV("Nummer;Von;Bis;Thema;Status\n3;01.11.2026;02.11.2026;Online-Banking;abgeschlossen");
  assert.equal(rows[0].from, "2026-11-01");
  assert.equal(rows[0].topics[0], "Onlinebanking");
  assert.throws(() => core.cleanRecord({ topics: ["Test"], from: "2026-11-03", to: "2026-11-01" }));
  assert.throws(() => core.cleanRecord({ topics: [] }));
});

test("report checker finds numbering gaps, next defaults and topic conflicts", () => {
  const core = sourceLoader()("src/lib/reports/core.js");
  const rows = [
    { id: "a", number: "1", to: "2026-10-30", status: "completed", topics: ["Onlinebanking"] },
    { id: "b", number: "2", status: "completed", topics: ["Sparbuch"] },
    { id: "c", number: "2", status: "open", topics: ["Kreditkarte"] },
    { id: "d", number: "5", status: "open", topics: ["Tagesgeld"] },
  ];
  const issues = core.numberingIssues(rows);
  assert.deepEqual([...issues.missing], [3, 4]);
  assert.deepEqual([...issues.duplicates], [2]);
  const next = core.nextReportDefaults(rows);
  assert.equal(next.number, "6");
  assert.equal(next.from, "2026-11-02");
  assert.equal(next.to, "2026-11-06");
  assert.deepEqual(rows.slice().sort(core.compareReports).map(r => r.id), ["d", "b", "c", "a"]);
  const conflicts = core.topicConflicts("Online-Banking; pushTAN; Bausparen", rows);
  assert.equal(conflicts.length, 2);
  assert.equal(conflicts[0].same[0].id, "a");
  assert.equal(conflicts[1].related[0].name, "Onlinebanking");
  assert.equal(core.topicConflicts("Onlinebanking", rows, "a").length, 0);
  assert.ok(core.searchable({ topics: ["SEPA-Überweisung"], attachments: [{ name: "KW44.docx" }] }).includes("uberweisung"));
});

test("nutrition targets follow Mifflin-St Jeor, goals and the safe minimum", () => {
  const n = sourceLoader()("src/lib/nutrition.ts");
  const p = { ...n.DEFAULT_PROFILE, sex: "male", age: 25, heightCm: 180, weightKg: 80, activity: "moderate", goal: "maintain" };
  // 10*80 + 6.25*180 - 5*25 + 5 = 1805
  assert.equal(n.bmr(p), 1805);
  const keep = n.targets(p);
  assert.equal(keep.tdee, Math.round(1805 * 1.55));
  assert.equal(keep.kcal, Math.round((1805 * 1.55) / 10) * 10);
  // 0.5 kg/week = 550 kcal/day less
  assert.equal(n.targets({ ...p, goal: "lose", rate: 0.5 }).kcal, Math.round((1805 * 1.55 - 550) / 10) * 10);
  const tiny = n.targets({ ...p, sex: "female", weightKg: 45, heightCm: 150, age: 60, activity: "sedentary", goal: "lose", rate: 1 });
  assert.equal(tiny.kcal, 1200);
  assert.equal(tiny.clamped, true);
  const manual = n.targets({ ...p, manualKcal: 2222 });
  assert.equal(manual.kcal, 2222);
  // balanced split: 30 % protein → kcal*0.3/4 g
  assert.equal(manual.protein, Math.round((2222 * 0.3) / 4));
  assert.equal(manual.fat, Math.round((2222 * 0.3) / 9));
});

test("nutrition arithmetic, dates, streaks and search", () => {
  const n = sourceLoader()("src/lib/nutrition.ts");
  const { BUILTIN_FOODS } = sourceLoader()("src/lib/nutrition-foods.ts");
  assert.deepEqual({ ...n.scale({ kcal: 372, protein: 13.5, carbs: 58.7, fat: 7 }, 50) }, { kcal: 186, protein: 6.8, carbs: 29.4, fat: 3.5 });
  assert.equal(n.shiftDay("2026-03-01", -1), "2026-02-28");
  assert.equal(n.shiftDay("2026-12-31", 1), "2027-01-01");
  // across the DST change in late March the date still moves by exactly one
  assert.equal(n.shiftDay("2026-03-29", 1), "2026-03-30");
  const e = (date, kcal) => ({ date, kcal, protein: 0, carbs: 0, fat: 0, createdAt: `${date}T08:00:00Z` });
  const entries = [e("2026-11-05", 500), e("2026-11-06", 700), e("2026-11-06", 300), e("2026-11-07", 100)];
  assert.equal(n.streak(entries, "2026-11-07"), 3);
  assert.equal(n.streak(entries, "2026-11-08"), 3, "the streak survives the morning before the first entry");
  assert.equal(n.streak(entries, "2026-11-09"), 0);
  const week = n.dailyKcal(entries, "2026-11-07", 3);
  assert.deepEqual([...week.map((d) => d.kcal)], [500, 1000, 100]);
  assert.equal(n.mealForTime(new Date(2026, 0, 1, 8, 0)), "breakfast");
  assert.equal(n.mealForTime(new Date(2026, 0, 1, 12, 30)), "lunch");
  assert.equal(n.mealForTime(new Date(2026, 0, 1, 19, 0)), "dinner");
  assert.equal(n.mealForTime(new Date(2026, 0, 1, 23, 30)), "snack");
  assert.equal(n.searchFoods("hahnchen", BUILTIN_FOODS)[0].name.startsWith("Hähnchenbrust"), true, "umlaut-insensitive");
  assert.equal(n.searchFoods("oats", BUILTIN_FOODS)[0].name, "Haferflocken", "English names are searchable");
  const ids = new Set(BUILTIN_FOODS.map((f) => f.id));
  assert.equal(ids.size, BUILTIN_FOODS.length, "built-in ids are unique");
  for (const f of BUILTIN_FOODS) {
    assert.ok(f.kcal >= 0 && f.kcal <= 900 && f.protein + f.carbs + f.fat <= 101, f.name);
    // energy from macros must roughly match the stated calories (alcohol and fibre aside)
    const fromMacros = f.protein * 4 + f.carbs * 4 + f.fat * 9;
    if (!/bier|wein/i.test(f.name) && f.kcal > 40) assert.ok(Math.abs(fromMacros - f.kcal) / f.kcal < 0.25, `${f.name}: ${fromMacros} vs ${f.kcal}`);
  }
});

test("nutrition sanitises Open Food Facts and AI data", () => {
  const n = sourceLoader()("src/lib/nutrition.ts");
  const off = n.parseOffProduct({
    code: "3017620422003", product_name: "Nutella", brands: "Ferrero, Nutella", serving_quantity: "15", quantity: "400 g",
    nutriments: { "energy-kcal_100g": 539, proteins_100g: "6,3", carbohydrates_100g: 57.5, fat_100g: 30.9 },
  });
  assert.equal(off.kcal, 539);
  assert.equal(off.protein, 6.3);
  assert.equal(off.brand, "Ferrero");
  assert.equal(off.serving, 15);
  assert.equal(off.unit, "g");
  assert.equal(n.parseOffProduct({ product_name: "Saft", quantity: "1 l", nutriments: { energy_100g: 188 } }).kcal, 45, "kJ fallback");
  assert.equal(n.parseOffProduct({ product_name: "Saft", quantity: "1 l", nutriments: { energy_100g: 188 } }).unit, "ml");
  assert.equal(n.parseOffProduct({ product_name: "x", nutriments: {} }), null);
  assert.equal(n.parseOffProduct({ product_name: "x", nutriments: { "energy-kcal_100g": 5000 } }), null);
  assert.equal(n.parseOffProduct(null), null);

  const items = n.cleanEstimate({ items: [
    { name: "Brötchen", grams: 120, kcal: 324, protein: 10.8, carbs: 64.8, fat: 1.8 },
    { name: "", grams: 10, kcal: 10 },
    { name: "Bad", grams: -5, kcal: 10 },
    { name: "Huge", grams: 100, kcal: 99999 },
    "nonsense",
  ] });
  assert.equal(items.length, 1);
  assert.deepEqual({ ...n.per100From(items[0], items[0].amount) }, { kcal: 270, protein: 9, carbs: 54, fat: 1.5 });
  assert.equal(n.per100From(items[0], 0), null);
  assert.deepEqual([...n.cleanEstimate({ items: "x" })], []);
  assert.equal(n.cleanMacros({ kcal: "abc" }), null);
  assert.equal(n.cleanMacros({ kcal: 100, protein: 500 }).protein, 100);
  assert.equal(n.cleanMacros({ kcal: 2000, protein: 150 }, 10000, 1000).protein, 150);

  const p = n.cleanProfile({ age: 500, heightCm: "abc", activity: "couch", rate: 7, waterGoalMl: 10, sex: "female" });
  assert.equal(p.age, 100);
  assert.equal(p.heightCm, n.DEFAULT_PROFILE.heightCm);
  assert.equal(p.activity, n.DEFAULT_PROFILE.activity);
  assert.equal(p.rate, n.DEFAULT_PROFILE.rate);
  assert.equal(p.waterGoalMl, 500);
  assert.equal(p.sex, "female");
});

test("nutrition store actions keep the slice consistent", () => {
  const { useEmber } = sourceLoader({}, { window: {} })("src/lib/store.ts");
  const s = () => useEmber.getState();
  assert.equal(s().nutrition.entries.length, 0);
  const base = { meal: "breakfast", name: "Ei", amount: 60, unit: "g", per100: { kcal: 143, protein: 12.6, carbs: 0.7, fat: 9.5 }, source: "builtin", kcal: 86, protein: 7.6, carbs: 0.4, fat: 5.7 };
  s().addFoodEntries([{ ...base, date: "2026-11-06" }, { ...base, date: "2026-11-06", meal: "lunch" }]);
  assert.equal(s().nutrition.entries.length, 2);
  assert.ok(s().nutrition.entries.every((e) => e.id && e.createdAt));
  assert.equal(s().copyMeal("2026-11-06", "2026-11-07", "breakfast"), 1);
  assert.equal(s().copyMeal("2026-11-06", "2026-11-07", "dinner"), 0);
  const copy = s().nutrition.entries.find((e) => e.date === "2026-11-07");
  assert.notEqual(copy.id, s().nutrition.entries[0].id);
  s().deleteFoodEntry(copy.id);
  s().restoreFoodEntry(copy);
  s().restoreFoodEntry(copy);
  assert.equal(s().nutrition.entries.filter((e) => e.id === copy.id).length, 1, "undo never duplicates");
  s().setWater("2026-11-07", 750);
  s().setWater("2026-11-07", -250);
  assert.equal(s().nutrition.water["2026-11-07"], undefined, "zero water removes the day");
  s().logWeight("2026-11-01", 80);
  s().logWeight("2026-11-05", 79.4);
  s().logWeight("2026-11-03", 79.9);
  assert.equal(s().nutrition.profile.weightKg, 79.4, "the newest weigh-in drives the target");
  s().logWeight("2026-11-05", 79.1);
  assert.equal(s().nutrition.weights.length, 3, "one weigh-in per day");
  s().updateNutritionProfile({ age: 9999 });
  assert.equal(s().nutrition.profile.age, 100);
  // a cloud snapshot from an older device with a partial slice must not break anything
  s().applyCloudState({ nutrition: { entries: [] } });
  assert.equal(s().nutrition.profile.waterGoalMl, 2500);
  assert.deepEqual([...s().nutrition.weights], []);
});

test("every nutrition text exists in English and German", () => {
  const src = ["src/app/nutrition/page.tsx", "src/components/nutrition/AddFoodSheet.tsx", "src/components/nutrition/charts.tsx"]
    .map((f) => readFileSync(path.join(root, f), "utf8")).join("\n");
  const keys = new Set([...src.matchAll(/t\("(nut\.[\w.]+)"/g)].map((m) => m[1]));
  const dynamic = {
    "nut.meal.": ["breakfast", "lunch", "snack", "dinner"],
    "nut.macro.": ["kcal", "protein", "carbs", "fat"],
    "nut.activity.": ["sedentary", "light", "moderate", "active", "very"],
    "nut.goal.": ["lose", "maintain", "gain"],
    "nut.preset.": ["balanced", "protein", "lowcarb"],
  };
  for (const [prefix, names] of Object.entries(dynamic)) for (const k of names) keys.add(prefix + k);
  assert.ok(keys.size > 100);
  const i18n = readFileSync(path.join(root, "src/lib/i18n.ts"), "utf8");
  const deStart = i18n.indexOf("const de: Dict");
  const en = i18n.slice(0, deStart), de = i18n.slice(deStart);
  for (const k of [...keys, "nav.nutrition"]) {
    assert.ok(en.includes(`"${k}":`), `missing English text ${k}`);
    assert.ok(de.includes(`"${k}":`), `missing German text ${k}`);
  }
});

test("Finanzguru import reads German exports, categories, transfers and duplicates", () => {
  const fg = sourceLoader()("src/lib/finance/finanzguru.ts");
  assert.equal(fg.parseAmount("-1.234,56 €", true), -1234.56);
  assert.equal(fg.parseAmount("1,234.56", false), 1234.56);
  assert.equal(fg.parseAmount("−12,30", true), -12.3);
  assert.equal(fg.parseAmount("abc", true), null);
  assert.equal(fg.parseDate("07.11.2026"), "2026-11-07");
  assert.equal(fg.parseDate("31.02.2026"), null);
  assert.equal(fg.parseDate("07.11.26"), "2026-11-07");
  assert.equal(fg.parseDate(46333), "2026-11-07", "Excel day serial");
  assert.equal(fg.parseDate("2026-11-07T00:00:00"), "2026-11-07");

  const csv = [
    "Finanzguru Export",
    "Buchungstag;Referenzkonto;Name Referenzkonto;Betrag;Waehrung;Beguenstigter/Auftraggeber;Verwendungszweck;Analyse-Hauptkategorie;Analyse-Unterkategorie",
    '01.11.2026;DE00;Girokonto;2.150,00;EUR;Sparkasse Heidelberg;"Gehalt November";Einnahmen;Gehalt',
    "02.11.2026;DE00;Girokonto;-45,90;EUR;REWE SAGT DANKE. 44301612//HEIDELBERG/DE;Einkauf;Lebensmittel & Drogerie;Supermarkt",
    "03.11.2026;DE00;Girokonto;-3,20;EUR;Café Rossi;Kaffee;Freizeit;Restaurants & Cafés",
    "03.11.2026;DE00;Girokonto;-3,20;EUR;Café Rossi;Kaffee;Freizeit;Restaurants & Cafés",
    "04.11.2026;DE00;Girokonto;-500,00;EUR;Tom Kurr;Sparen;Umbuchung;Eigene Konten",
    "04.11.2026;DE01;Tagesgeld;500,00;EUR;Tom Kurr;Sparen;Umbuchung;Eigene Konten",
    "05.11.2026;DE00;Girokonto;-19,99;USD;Shop;USD Kauf;Shopping;Elektronik",
    "06.11.2026;DE00;Girokonto;12,99;EUR;Amazon;Erstattung;Shopping;Online-Handel",
    ";;;;;;;;",
  ].join("\r\n");
  const out = fg.parseImport(fg.parseDelimited(csv));
  assert.deepEqual([...out.accounts], ["Girokonto", "Tagesgeld"]);
  assert.equal(out.skipped, 1, "the USD row is skipped");
  assert.equal(out.rows.length, 7);
  const [salary, rewe, coffee1, coffee2] = out.rows;
  assert.equal(salary.kind, "income");
  assert.equal(salary.amount, 2150);
  assert.equal(salary.category, "Salary");
  assert.equal(rewe.category, "Groceries");
  assert.equal(rewe.amount, 45.9);
  assert.ok(rewe.note.startsWith("Rewe"), rewe.note);
  assert.equal(coffee1.category, "Dining", "the subcategory is more specific than 'Freizeit'");
  assert.notEqual(coffee1.importKey, coffee2.importKey, "two identical coffees are two purchases");
  assert.equal(out.rows.filter((r) => r.transfer).length, 2);
  const refund = out.rows.find((r) => r.note.includes("Erstattung"));
  assert.equal(refund.kind, "income");
  assert.equal(refund.category, "Other", "a refund is not shopping");
  // the same export parsed again yields the same keys → re-import adds nothing
  const again = fg.parseImport(fg.parseDelimited(csv));
  assert.deepEqual([...again.rows.map((r) => r.importKey)], [...out.rows.map((r) => r.importKey)]);

  // minimal export with only the known core columns, numbers as numbers (from Excel)
  const minimal = fg.parseImport([
    ["Buchungstag", "Betrag", "Beguenstigter/Auftraggeber", "Verwendungszweck", "Name Referenzkonto"],
    [46333, -9.99, "SPOTIFY", "Premium", "Giro"],
  ]);
  assert.equal(minimal.rows[0].date, "2026-11-07");
  assert.equal(minimal.rows[0].category, "Subscriptions", "no category column → rule-based");
  assert.throws(() => fg.parseImport([["Datum der Sache", "Wert"], ["x", "y"]]), (e) => e.found.length === 2);
});

test("importing transactions skips known rows and can be undone", () => {
  const { useEmber } = sourceLoader({}, { window: {} })("src/lib/store.ts");
  const s = () => useEmber.getState();
  s().addTxn({ kind: "expense", amount: 5, category: "Other", date: "2026-11-01", note: "manual" });
  const row = (k) => ({ kind: "expense", amount: 3.2, category: "Dining", date: "2026-11-03", note: "Café", importKey: k, importBatch: "b1", account: "Giro" });
  assert.equal(s().importTxns([row("fg:a:1"), row("fg:a:2"), row("fg:a:1")]), 2, "duplicates inside one file are dropped too");
  assert.equal(s().importTxns([{ ...row("fg:a:1"), importBatch: "b2" }, { ...row("fg:b:1"), importBatch: "b2" }]), 1);
  assert.equal(s().txns.length, 4);
  assert.equal(s().deleteTxnBatch("b1"), 2);
  assert.equal(s().txns.length, 2);
  assert.ok(s().txns.some((t) => t.note === "manual"), "manual entries are never touched");
});

test("every Finanzguru import text exists in English and German", () => {
  const src = readFileSync(path.join(root, "src/components/finance/FinanzguruImport.tsx"), "utf8") + readFileSync(path.join(root, "src/app/finance/page.tsx"), "utf8");
  const keys = new Set([...src.matchAll(/t[r]?\("(fin\.fg\.[\w.]+)"/g)].map((m) => m[1]));
  assert.ok(keys.size > 25);
  const i18n = readFileSync(path.join(root, "src/lib/i18n.ts"), "utf8");
  const deStart = i18n.indexOf("const de: Dict");
  for (const k of [...keys, "fin.cat.Insurance", "fin.cat.Cash", "fin.cat.Fees"]) {
    assert.ok(i18n.slice(0, deStart).includes(`"${k}":`), `missing English ${k}`);
    assert.ok(i18n.slice(deStart).includes(`"${k}":`), `missing German ${k}`);
  }
});

test("the Supabase client loads on demand, once, and recovers from a failed load", async () => {
  let loads = 0, created = 0, fail = true;
  const sdk = new Proxy({}, { get(_, key) {
    if (key === "createClient") return () => ({ id: ++created });
    return undefined;
  } });
  const env = { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "key" };
  const make = (environment) => sourceLoader({
    "@supabase/supabase-js": new Proxy({}, { get(_, key) {
      if (key === "__esModule") return true;
      loads++;
      if (fail) { fail = false; throw new Error("chunk failed"); }
      return sdk[key];
    } }),
    "./store": { useEmber: { getState: () => ({}) } },
    "./crypto": { VAULT_STORAGE_KEY: "vault" },
  }, { process: { env: environment } })("src/lib/cloud.ts");
  assert.equal(await make({}).supabase(), null, "not configured → no client, nothing loaded");
  assert.equal(loads, 0);
  const cloud = make(env);
  await assert.rejects(cloud.supabase(), /chunk failed/);
  const [a, b] = await Promise.all([cloud.supabase(), cloud.supabase()]);
  assert.equal(a, b, "one client for everyone");
  assert.equal(created, 1);
});

test("route transitions navigate inside the view transition and never hang", async () => {
  const timers = [];
  let started = 0, done = null, navigated = 0;
  const document = {
    startViewTransition: (update) => {
      started++;
      done = update();
      return { ready: Promise.resolve(), finished: done };
    },
  };
  const window = { location: { href: "https://ember.app/tasks", origin: "https://ember.app", pathname: "/tasks" } };
  const rt = sourceLoader({}, {
    document, window, URL,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
  })("src/lib/routeTransition.ts");

  rt.transitionTo(() => navigated++);
  assert.equal(started, 1);
  assert.equal(navigated, 1, "the navigation runs inside the transition");
  let settled = false;
  done.then(() => { settled = true; });
  await Promise.resolve();
  assert.equal(settled, false, "the old frame is held until the page mounts");
  rt.routeReady();
  await Promise.resolve();
  assert.equal(settled, true);

  // a page that never mounts cannot freeze the screen
  rt.transitionTo(() => navigated++);
  let released = false;
  done.then(() => { released = true; });
  const guard = timers.at(-1);
  assert.equal(guard.ms, 1500);
  guard.fn();
  await Promise.resolve();
  assert.equal(released, true);

  assert.equal(rt.isRouteChange("/habits"), true);
  assert.equal(rt.isRouteChange("/tasks?view=list"), false, "same page, other query: no transition");
  assert.equal(rt.isRouteChange("https://example.com/x"), false);

  // without View Transitions the navigation simply happens
  const plain = sourceLoader({}, { document: {}, window, URL, setTimeout })("src/lib/routeTransition.ts");
  let direct = 0;
  plain.transitionTo(() => direct++);
  assert.equal(direct, 1);
});

test("lighting: falloff, position and frame-rate independent follow", () => {
  const l = sourceLoader()("src/lib/lighting.ts");
  const box = { left: 100, top: 100, right: 300, bottom: 200, width: 200, height: 100 };
  assert.equal(l.distanceToBox(150, 150, box), 0, "inside");
  assert.equal(l.distanceToBox(300, 200, box), 0, "on the edge counts as inside");
  assert.equal(l.distanceToBox(350, 150, box), 50);
  assert.equal(l.distanceToBox(303, 204, box), 5, "corner distance is diagonal");

  assert.equal(l.litStrength(0, 170), 1);
  assert.equal(l.litStrength(170, 170), 0);
  assert.equal(l.litStrength(500, 170), 0);
  assert.equal(l.litStrength(40, 0), 0, "no reach: only the pane under the pointer");
  assert.equal(l.litStrength(0, 0), 1);
  // a neighbour never outshines the pane the pointer is on, and it fades monotonically
  let prev = 1;
  for (let d = 1; d <= 170; d += 13) {
    const s = l.litStrength(d, 170);
    assert.ok(s < prev && s >= 0 && s <= 0.8, `d=${d} s=${s}`);
    prev = s;
  }

  const centre = l.lightPosition(200, 150, box);
  assert.deepEqual([centre.mx, centre.my], [50, 50]);
  assert.equal(Math.round(l.lightPosition(200, 50, box).angle), 0, "light above: the ring's bright end points up");
  assert.equal(Math.round(l.lightPosition(400, 150, box).angle), 90, "light to the right");
  assert.equal(Math.round(l.lightPosition(200, 300, box).angle), 180, "light below");
  assert.ok(l.lightPosition(350, 150, box).mx > 100, "outside the pane the position runs past 100%");
  assert.ok(l.lightPosition(50, 150, box).mx < 0);

  // two 120 Hz frames move the light exactly as far as one 60 Hz frame
  const full = l.followFactor(1000 / 60, 55);
  const half = l.followFactor(1000 / 120, 55);
  assert.ok(Math.abs(1 - (1 - half) ** 2 - full) < 1e-12);
  assert.equal(l.followFactor(0, 55), 0);
  assert.ok(full > 0.2 && full < 0.35, "about a quarter of the way per 60 Hz frame");

  // the pressed pane is the innermost one under the point
  const outer = { left: 0, top: 0, right: 400, bottom: 400, width: 400, height: 400 };
  const inner = { left: 100, top: 100, right: 200, bottom: 200, width: 100, height: 100 };
  assert.equal(l.innermostAt(150, 150, [outer, inner]), 1);
  assert.equal(l.innermostAt(300, 300, [outer, inner]), 0);
  assert.equal(l.innermostAt(900, 900, [outer, inner]), -1);
});

test("glass: lighting variables are registered non-inheriting and taken explicitly by the light layers", () => {
  const css = readFileSync(path.join(root, "src/app/globals.css"), "utf8");
  for (const name of ["--mx", "--my", "--lit", "--gx", "--gy", "--glow", "--lens-angle", "--lens-ring", "--mag-x", "--mag-y"]) {
    const rule = css.match(new RegExp(`@property ${name} \\{([^}]*)\\}`));
    assert.ok(rule, `${name} is registered`);
    assert.match(rule[1], /inherits:\s*false/, `${name} must not inherit: an inheriting custom property invalidates the whole card every frame`);
  }
  // a registered non-inheriting property reaches a pseudo-element only through an explicit `inherit`
  const block = (selector) => {
    const start = css.indexOf(selector);
    assert.ok(start >= 0, selector);
    return css.slice(start, css.indexOf("\n}", start));
  };
  const ring = block('[data-glass="on"] .glass-strong:not(.glass-edge)::before {');
  const chrome = block('[data-glass="on"] .glass-edge::before {');
  const glow = block('[data-glass="on"] .glass-strong::after {');
  for (const [name, text] of [["ring", ring], ["chrome ring", chrome]]) {
    for (const v of ["--mx", "--my", "--lit", "--lens-ring"]) assert.ok(text.includes(`${v}: inherit;`), `${name} inherits ${v}`);
  }
  for (const v of ["--gx", "--gy", "--glow"]) assert.ok(glow.includes(`${v}: inherit;`), `glow inherits ${v}`);
  // the glow must not depend on the rim's variables: a neighbour updates those every frame
  assert.ok(!/var\(--(mx|my|lit)\)/.test(glow), "the glow layer must not read --mx/--my/--lit");
  // the cursor position must never be written on <html> again
  const provider = readFileSync(path.join(root, "src/components/shell/LightingProvider.tsx"), "utf8");
  assert.ok(!/documentElement/.test(provider), "LightingProvider must not write on <html>");
});

test("motion: springs are described by feel and resolve to sane physics", () => {
  const m = sourceLoader()("src/lib/motion.ts");
  const zeta = (s) => s.damping / (2 * Math.sqrt(s.stiffness * s.mass));
  const peak = (s) => {
    let top = 0;
    for (let t = 0; t <= 3; t += 0.001) top = Math.max(top, m.springValue(s, t));
    return top;
  };
  // a spring is [how long it looks, how much it bounces]; 0 bounce is critically damped
  assert.ok(Math.abs(zeta(m.spring(0.36)) - 1) < 1e-9);
  assert.ok(Math.abs(zeta(m.spring(0.4, 0.3)) - 0.7) < 1e-9);
  assert.ok(m.spring(0.2).stiffness > m.spring(0.4).stiffness, "shorter means stiffer");
  for (const name of Object.keys(m.SPRING_SPEC)) assert.equal(m.SPRING[name].type, "spring");

  // surfaces, heavy things and data never overshoot; controls barely; only `bouncy` visibly, and politely
  for (const name of ["smooth", "gentle", "fill"]) assert.ok(peak(m.SPRING[name]) <= 1 + 1e-9, `${name} must not overshoot`);
  assert.ok(peak(m.SPRING.snappy) < 1.01, "snappy overshoots by under 1%");
  const bounce = peak(m.SPRING.bouncy);
  assert.ok(bounce > 1.02 && bounce < 1.08, `bouncy overshoots 2-8% (got ${bounce})`);

  // perceived duration: a critically damped spring is within 2% of its target by then
  assert.ok(m.springValue(m.SPRING.smooth, m.SPRING_SPEC.smooth[0]) > 0.98);
  assert.equal(m.springValue(m.SPRING.smooth, 0), 0);
  // the settle time CSS needs really is where the curve has arrived
  for (const name of Object.keys(m.SPRING_SPEC)) {
    const ms = m.springSettleMs(m.SPRING[name]);
    assert.ok(Math.abs(1 - m.springValue(m.SPRING[name], ms / 1000)) <= 0.001, name);
  }

  // leaving is quicker than arriving
  assert.ok(m.EXIT.duration < m.DURATION.base);
  assert.ok(m.scrim.exit.transition.duration < m.scrim.animate.transition.duration);
  // a cascade is tight and capped: row 50 does not arrive seconds after row 1
  assert.equal(m.staggerDelay(0), 0);
  assert.ok(m.staggerDelay(3) > m.staggerDelay(2));
  assert.equal(m.staggerDelay(50), m.staggerDelay(8));
  assert.ok(m.staggerDelay(50) <= 0.3);
  // glass joins by moving: the card preset must not fade in
  assert.ok(!("opacity" in m.card.initial), "a glass card fading in would sit under a fading wrapper");
});

test("motion: CSS and Framer Motion run on the same springs", () => {
  const m = sourceLoader()("src/lib/motion.ts");
  const css = readFileSync(path.join(root, "src/app/globals.css"), "utf8");
  for (const name of Object.keys(m.SPRING_SPEC)) {
    const { ms, easing } = m.springCss(name);
    assert.ok(easing.startsWith("linear(0, ") && easing.endsWith(", 1)"), name);
    assert.ok(css.includes(`--spring-${name}: ${easing};`), `globals.css is out of step with SPRING_SPEC.${name}; it should carry\n  --spring-${name}: ${easing};`);
    assert.ok(css.includes(`--spring-${name}-ms: ${ms}ms;`), `--spring-${name}-ms should be ${ms}ms`);
  }
});

test("motion: no component invents its own spring or curve", () => {
  const { readdirSync, statSync } = require("node:fs");
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.tsx?$/.test(name)) files.push(full);
    }
  };
  walk(path.join(root, "src"));
  const offenders = [];
  for (const file of files) {
    if (file.endsWith(path.join("lib", "motion.ts"))) continue;
    const text = readFileSync(file, "utf8");
    // physics and bezier literals belong in src/lib/motion.ts, by name
    if (/\b(stiffness|damping)\s*:/.test(text)) offenders.push(`${path.relative(root, file)}: raw spring`);
    if (/ease:\s*\[\s*\d/.test(text)) offenders.push(`${path.relative(root, file)}: raw bezier`);
    // presses are CSS (globals.css, "controls"): one recipe for every button
    if (/whileTap=/.test(text)) offenders.push(`${path.relative(root, file)}: whileTap`);
  }
  assert.deepEqual(offenders, []);
  // and the stylesheet names its house curve once
  const css = readFileSync(path.join(root, "src/app/globals.css"), "utf8");
  assert.equal(css.split("cubic-bezier(0.22, 1, 0.36, 1)").length - 1, 1, "use var(--ease-out)");
});

test("motion: entrances move glass, they never fade it, and controls leave transform to Framer", () => {
  const css = readFileSync(path.join(root, "src/app/globals.css"), "utf8");
  const keyframes = (name) => {
    const start = css.indexOf(`@keyframes ${name} {`);
    assert.ok(start >= 0, `@keyframes ${name}`);
    return css.slice(start, css.indexOf("\n}", start));
  };
  // what carries whole panes: page cascade, view changes, growing bars
  for (const name of ["rise", "settle", "view-turn", "grow-y", "grow-x"]) {
    const body = keyframes(name);
    assert.match(body, /transform:/, name);
    assert.ok(!/opacity/.test(body), `${name} must be transform only: a fading parent strips the frosting off every pane inside it`);
  }
  // the control recipe: scale (not transform, which Framer Motion drives) and no opacity
  const start = css.indexOf('button,\n[role="button"],\n.pressable {');
  assert.ok(start >= 0, "the control recipe");
  const recipe = css.slice(start, css.indexOf("\n}", start));
  assert.match(recipe, /transition:\s*scale /);
  assert.ok(!/transform|opacity/.test(recipe), "a CSS transition on a property Framer Motion drives smears its animation");
  const control = css.match(/--t-control:([^;]*);/);
  assert.ok(control && !/transform|opacity/.test(control[1]));
  // the route template drops .page-enter once the entrance has played
  const template = readFileSync(path.join(root, "src/app/template.tsx"), "utf8");
  assert.match(template, /setEntering\(false\)/);
});

test("money is written the way the interface language writes it", () => {
  const settings = { language: "de" };
  const load = sourceLoader({ "./store": { useEmber: { getState: () => ({ settings }) } } });
  const { eur } = load("src/lib/money.ts");
  const norm = (s) => s.replace(/ | /g, " ");
  assert.equal(norm(eur(1850)), "1.850 €");
  assert.equal(norm(eur(484.2)), "484,20 €");
  assert.equal(norm(eur(-12.5)), "-12,50 €");
  settings.language = "en";
  assert.equal(eur(1850), "€1,850");
  assert.equal(eur(484.2), "€484.20");
  // nothing still formats money in English only
  const dates = readFileSync(path.join(root, "src/lib/dates.ts"), "utf8");
  assert.ok(!/export const eur/.test(dates), "eur lives in src/lib/money.ts");
});

test("surface styles: each one is wired end to end, and Liquid Glass stays the default", () => {
  const css = readFileSync(path.join(root, "src/app/globals.css"), "utf8");
  const types = readFileSync(path.join(root, "src/lib/types.ts"), "utf8");
  const i18n = readFileSync(path.join(root, "src/lib/i18n.ts"), "utf8");
  const layout = readFileSync(path.join(root, "src/app/layout.tsx"), "utf8");
  const applier = readFileSync(path.join(root, "src/components/ui/ThemeApplier.tsx"), "utf8");
  const lighting = readFileSync(path.join(root, "src/components/shell/LightingProvider.tsx"), "utf8");
  const styles = JSON.parse(types.match(/SURFACE_STYLES: SurfaceStyle\[\] = (\[[^\]]*\])/)[1].replace(/"/g, '"'));
  assert.deepEqual(styles, ["glass", "neo", "clay"]);
  const en = i18n.slice(i18n.indexOf("const en: Dict"), i18n.indexOf("const de: Dict"));
  const de = i18n.slice(i18n.indexOf("const de: Dict"), i18n.indexOf("const DICT"));
  for (const id of styles) {
    for (const dict of [en, de]) {
      assert.ok(dict.includes(`"style.${id}":`) && dict.includes(`"style.${id}Desc":`), `style.${id} in both languages`);
    }
    if (id === "glass") continue;
    // a material, in both appearances
    assert.ok(css.includes(`:root[data-style="${id}"] {`), `${id} tokens`);
    assert.ok(css.includes(`:root[data-style="${id}"][data-appearance="light"] {`), `${id} light tokens`);
    assert.ok(css.includes(`:root[data-style="${id}"] :is(.panel, .glass, .glass-strong) {`), `${id} surfaces`);
  }
  // the default is glass, on first paint and after hydration, and glass effects need the glass style
  assert.match(layout, /st=s\.surfaceStyle\|\|"glass";d\.style=st;d\.glass=s\.liquidGlass===false\|\|st!=="glass"\?"off":"on"/);
  assert.match(applier, /surfaceStyle \?\? "glass"\) === "glass"/);
  assert.match(lighting, /surfaceStyle \?\? "glass"\) === "glass"/);
  // nothing in the style section mixes colours in a polar space (the build
  // rewrites oklch() to lab(), and a polar mix then took the theme's hue)
  const section = css.slice(css.lastIndexOf("/*", css.indexOf("Surface styles — neumorphism and claymorphism")));
  assert.ok(!/color-mix\(in oklch/.test(section), "mix in oklab in the surface styles");
  // every rule of the section is scoped to a style, so Liquid Glass is untouched
  const rules = section.replace(/\/\*[\s\S]*?\*\//g, "").match(/[^{}]+\{/g).map((r) => r.slice(0, -1).trim()).filter((r) => r && !r.startsWith("@"));
  // split a selector list on its top-level commas (not the ones inside :is())
  const parts = (sel) => {
    const out = [];
    let depth = 0, cur = "";
    for (const ch of sel) {
      if (ch === "(") depth++;
      if (ch === ")") depth--;
      if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += ch;
    }
    return [...out, cur.trim()].filter(Boolean);
  };
  for (const r of rules) {
    for (const part of parts(r)) assert.match(part, /^:root(\[data-style=|:is\(\[data-style=)/, `unscoped rule: ${part}`);
  }
});

test("depth: 3D tilt only in the solid styles, and cheap to drive", () => {
  const css = readFileSync(path.join(root, "src/app/globals.css"), "utf8");
  const provider = readFileSync(path.join(root, "src/components/shell/DepthProvider.tsx"), "utf8");
  // the tilt variables are written every frame: they must not invalidate the card's contents
  for (const name of ["--tilt-x", "--tilt-y", "--tilt-sign", "--tilt-z", "--tilt-max"]) {
    const rule = css.match(new RegExp(`@property ${name} \\{([^}]*)\\}`));
    assert.ok(rule, `${name} is registered`);
    assert.match(rule[1], /inherits:\s*false/);
  }
  // off in glass, with reduced effects and with reduced motion
  assert.match(provider, /if \(style === "glass" \|\| reduced\) return;/);
  assert.match(provider, /prefers-reduced-motion: reduce/);
  // reading panes never tilt: only interactive cards and opted-in elements
  assert.match(provider, /const TILTABLE = "\.panel-hover, \[data-tilt\]";/);
  // a touch must be held before it tilts, so a scroll never does
  assert.match(provider, /TOUCH_HOLD_MS = \d+/);
  assert.match(provider, /pointercancel/);
  // the tilt itself is scoped to the solid styles
  assert.ok(css.includes(':root:is([data-style="neo"], [data-style="clay"]) [data-tilting] {'));
});

/* ---- the cat ------------------------------------------------------------ */

test("pet: time is kind — values fall to their floors and never past them", () => {
  const pet = sourceLoader()("src/lib/pet.ts");
  const t0 = Date.UTC(2026, 10, 1, 12);
  const p = pet.newPet(t0);
  // a month away: hungry, a bit lonely and low, but there, and rested
  const later = pet.tickPet(p, t0 + 30 * 86_400_000);
  assert.equal(later.fullness, pet.FLOOR.fullness);
  assert.ok(later.mood >= pet.FLOOR.mood && later.affection >= pet.FLOOR.affection);
  assert.equal(later.energy, 100);
  // a few hours: a little hungrier, nothing dramatic
  const hours = pet.tickPet(p, t0 + 3 * 3_600_000);
  assert.ok(hours.fullness < p.fullness && hours.fullness > 50);
  // a clock that went backwards changes nothing
  assert.equal(pet.tickPet(p, t0 - 3_600_000), p);
  // one meal and a stroke and things are looking up
  const fed = pet.actOnPet(later, { kind: "feed" }, later.updatedAt);
  assert.ok(fed.fullness >= 40 && fed.mood > later.mood);
  const stroked = pet.actOnPet(fed, { kind: "stroke", seconds: 10 }, fed.updatedAt);
  assert.ok(stroked.affection > fed.affection);
  // a full cat leaves most of the bowl
  assert.ok(pet.actOnPet({ ...fed, fullness: 95 }, { kind: "feed" }, fed.updatedAt).fullness <= 100);
  // playing tires; it never takes energy below its floor
  let tired = fed;
  for (let i = 0; i < 20; i++) tired = pet.actOnPet(tired, { kind: "play", seconds: 30 }, fed.updatedAt);
  assert.equal(tired.energy, pet.FLOOR.energy);
  // no treat to give, nothing changes
  const none = { ...fed, treats: 0 };
  assert.equal(pet.actOnPet(none, { kind: "treat" }, fed.updatedAt), none);
});

test("pet: stored records are cleaned, whatever they hold", () => {
  const pet = sourceLoader()("src/lib/pet.ts");
  const clean = pet.withPetDefaults({ name: "  " + "x".repeat(60), coat: "dragon", fullness: Number.NaN, mood: 500, energy: -9, treats: 999, rewarded: ["t:1", 7] });
  assert.equal(clean.name.length, 24);
  assert.equal(clean.coat, "tabby");
  assert.equal(clean.mood, 100);
  assert.equal(clean.energy, pet.FLOOR.energy);
  assert.equal(clean.treats, pet.MAX_TREATS);
  assert.deepEqual([...clean.rewarded], ["t:1"]);
  assert.ok(Number.isFinite(clean.fullness));
  assert.equal(pet.withPetDefaults(undefined).name, "Mochi");
});

test("pet: finishing things earns treats, once each, and never costs one", () => {
  const { useEmber } = sourceLoader({}, { window: {} })("src/lib/store.ts");
  const { todayKey } = sourceLoader()("src/lib/dates.ts");
  const s = () => useEmber.getState();
  const start = s().pet.treats;
  s().addTask({ title: "Write report" });
  const id = s().tasks[0].id;
  s().updateTask(id, { status: "done" });
  assert.equal(s().pet.treats, start + 1);
  // unticked and ticked again: no second treat, and the first one stays
  s().updateTask(id, { status: "todo" });
  assert.equal(s().pet.treats, start + 1);
  s().updateTask(id, { status: "done" });
  assert.equal(s().pet.treats, start + 1);
  // dragged into Done on the board counts too
  s().addTask({ title: "Second" });
  s().moveTask(s().tasks[0].id, "done");
  assert.equal(s().pet.treats, start + 2);
  // a habit kept today earns one; back-filling an old day does not
  s().addHabit({ name: "Read", color: "sky", icon: "book" });
  const h = s().habits[0].id;
  s().toggleHabit(h, "2020-01-01");
  assert.equal(s().pet.treats, start + 2);
  s().toggleHabit(h, todayKey());
  s().toggleHabit(h, todayKey());
  s().toggleHabit(h, todayKey());
  assert.equal(s().pet.treats, start + 3);
  // giving a treat takes it from the jar
  s().petAct({ kind: "treat" });
  assert.equal(s().pet.treats, start + 2);
  // the jar has a lid
  for (let i = 0; i < 60; i++) {
    s().addTask({ title: `t${i}` });
    s().updateTask(s().tasks[0].id, { status: "done" });
  }
  assert.equal(s().pet.treats, 30);
  // a snapshot from another device brings its cat along, cleaned
  s().applyCloudState({ pet: { name: "Luna", coat: "calico", treats: 4 } });
  assert.equal(s().pet.name, "Luna");
  assert.equal(s().pet.coat, "calico");
  assert.equal(s().pet.fullness, 75);
  // and one from an older version without a cat leaves this one alone
  s().applyCloudState({ tasks: s().tasks });
  assert.equal(s().pet.name, "Luna");
  // name and coat are checked on the way in
  s().updatePet({ name: "", coat: "unicorn" });
  assert.equal(s().pet.name, "Luna");
  assert.equal(s().pet.coat, "calico");
});

test("pet: the cat syncs, its sounds start off, and three.js loads only on demand", () => {
  const cloud = readFileSync(path.join(root, "src/lib/cloud.ts"), "utf8");
  assert.match(cloud, /pet: s\.pet,/);
  const store = readFileSync(path.join(root, "src/lib/store.ts"), "utf8");
  assert.match(store, /pet: withPetDefaults\(p\.pet\)/, "older saves get a cat");
  assert.ok(!/petSounds:\s*true/.test(store), "cat sounds are off unless switched on");
  assert.match(readFileSync(path.join(root, "src/components/pet/catSounds.ts"), "utf8"), /settings\.petSounds/);

  // three.js and the 3D modules are reachable only through the lazy, client-only import
  const lazy = readFileSync(path.join(root, "src/components/pet/LazyPetScene.tsx"), "utf8");
  assert.match(lazy, /dynamic\(\(\) => import\("\.\/PetScene"\), \{ ssr: false/);
  const { readdirSync, statSync } = require("node:fs");
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.tsx?$/.test(name)) files.push(full);
    }
  };
  walk(path.join(root, "src"));
  const threeInside = new Set(
    ["PetScene.tsx", "room.ts", "rig.ts", "brain.ts", "coats.ts", "catModel.ts", "lids.ts", "pose.ts"]
      .map((f) => path.join(root, "src/components/pet", f)),
  );
  const offenders = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    if (/^import (?!type )[^;]*from "(three|@react-three\/[\w-]+)"/m.test(text) && !threeInside.has(file)) offenders.push(path.relative(root, file));
    // anything else may only take types from the 3D modules
    if (!threeInside.has(file) && /^import (?!type )[^;]*from "(@\/components\/pet|\.)\/(PetScene|room|rig|brain|coats|catModel|lids|pose)"/m.test(text)) offenders.push(`${path.relative(root, file)} imports a 3D module`);
  }
  // (coats.ts paints with three.js: the coat picker takes its colours from palettes.ts instead)
  assert.deepEqual(offenders, []);
});

test("pet: every text exists in English and German", () => {
  const files = ["src/app/pet/page.tsx", "src/components/pet/PetUI.tsx", "src/components/widgets/PetWidget.tsx", "src/components/pet/PetRewardNote.tsx"];
  const src = files.map((f) => readFileSync(path.join(root, f), "utf8")).join("\n");
  const keys = new Set([...src.matchAll(/(?:t|say)\("((?:pet|w)\.[\w.]+)"/g)].map((m) => m[1]));
  const dynamic = {
    "pet.stat.": ["fullness", "mood", "energy", "affection"],
    "pet.mood.": ["delighted", "happy", "content", "meh", "low"],
    "pet.need.": ["hungry", "tired", "lonely", "bored"],
    "pet.status.": ["relaxing", "exploring", "sleeping", "eating", "playing", "purring", "grooming", "hungry", "greeting"],
    "pet.coat.": ["tabby", "ginger", "black", "white", "grey", "calico"],
  };
  for (const [prefix, names] of Object.entries(dynamic)) for (const k of names) keys.add(prefix + k);
  for (const k of ["pet.todayOne", "pet.todayMany", "pet.treatOne", "pet.treatMany"]) keys.add(k);
  assert.ok(keys.size > 50);
  const i18n = readFileSync(path.join(root, "src/lib/i18n.ts"), "utf8");
  const deStart = i18n.indexOf("const de: Dict");
  const en = i18n.slice(0, deStart), de = i18n.slice(deStart);
  for (const k of [...keys, "nav.pet"]) {
    assert.ok(en.includes(`"${k}":`), `missing English text ${k}`);
    assert.ok(de.includes(`"${k}":`), `missing German text ${k}`);
  }
});

test("pet: the model and the coats are in place, small, and CC0", () => {
  const dir = path.join(root, "public/pet");
  // the model: a binary glTF with a skinned, compressed mesh and no colour map
  const glb = readFileSync(path.join(dir, "cat.glb"));
  assert.ok(glb.length < 1.2e6, `cat.glb is ${glb.length} bytes`);
  assert.equal(glb.toString("ascii", 0, 4), "glTF");
  assert.equal(glb.readUInt32LE(4), 2);
  const json = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
  for (const ext of ["EXT_meshopt_compression", "KHR_mesh_quantization"]) assert.ok(json.extensionsRequired.includes(ext), ext);
  const prim = json.meshes[0].primitives[0];
  for (const a of ["POSITION", "NORMAL", "TEXCOORD_0", "JOINTS_0", "WEIGHTS_0"]) assert.ok(a in prim.attributes, a);
  const verts = json.accessors[prim.attributes.POSITION].count;
  assert.ok(verts > 10000 && verts < 60000, `vertex count ${verts}`);
  assert.equal(json.accessors[prim.attributes.JOINTS_0].count, verts);
  assert.equal(json.materials[prim.material].pbrMetallicRoughness?.baseColorTexture, undefined, "the coat is chosen at run time");
  assert.equal(json.nodes.find((n) => n.mesh === 0).extras.license, "CC0-1.0");

  // a coat for every coat the cat can have, each a modest JPEG
  const coats = [...readFileSync(path.join(root, "src/lib/pet.ts"), "utf8").match(/COATS = \[([^\]]+)\]/)[1].matchAll(/"(\w+)"/g)].map((m) => m[1]);
  assert.equal(coats.length, 6);
  const model = readFileSync(path.join(root, "src/components/pet/catModel.ts"), "utf8");
  for (const id of coats) {
    const jpg = readFileSync(path.join(dir, `coat-${id}.jpg`));
    assert.ok(jpg[0] === 0xff && jpg[1] === 0xd8, `coat-${id}.jpg is a JPEG`);
    assert.ok(jpg.length < 1.3e6, `coat-${id}.jpg is ${jpg.length} bytes`);
    assert.match(model, new RegExp(`\\b${id}: \\["#[0-9a-f]{6}", "#[0-9a-f]{6}"\\]`), `eyelid colours for ${id}`);
  }
  assert.match(model, /"\/pet\/cat\.glb"/);
  assert.match(model, /`\/pet\/coat-\$\{id\}\.jpg`/);

  // the skeleton: 32 bones, every parent listed before its children, tail bones counted right
  const bones = [...model.matchAll(/\{ name: "(\w+)", parent: (null|"(\w+)")/g)].map((m) => ({ name: m[1], parent: m[3] ?? null }));
  assert.equal(bones.length, 32);
  bones.forEach((b, i) => {
    if (b.parent) assert.ok(bones.slice(0, i).some((x) => x.name === b.parent), `${b.name} before its parent ${b.parent}`);
  });
  assert.equal(Number(model.match(/TAIL_BONES = (\d+)/)[1]), bones.filter((b) => b.name.startsWith("tail")).length);

  // where it came from, and under what terms
  const readme = readFileSync(path.join(dir, "README.md"), "utf8");
  for (const s of ["Grab3D", "CC0 1.0", "grab3d.com/models/animals/cat", "AI-assisted", "1f6af2bf9d0cb49765c7fd681f9d94cef0f014ddb1a000a2cb5bcc8dd3a8140c"]) assert.ok(readme.includes(s), s);
});

test("pet: the cat's mind settles — food before the laser, a ball is reached or let go", () => {
  const THREE = require("three");
  const { CatBrain } = sourceLoader()("src/components/pet/brain.ts");
  const noop = () => {};
  const voice = { meow: noop, purr: noop, ateTreat: noop, ateFood: noop, played: noop, caught: noop, bat: noop, slowBlink: noop };
  const senses = (t, extra) => ({
    t, dt: 1 / 30, stats: { fullness: 50, mood: 70, energy: 90, affection: 50 }, petting: false, pointer: null,
    laser: null, ball: null, bowl: null, bed: null, treat: null, idleFor: 0, camera: new THREE.Vector3(0, 1, 3), radius: 1.1, ...extra,
  });

  // laser on and food in the bowl: it walks to the bowl and eats, without flipping every frame
  const a = new CatBrain(voice, { x: 0, z: 0 });
  const bowl = { x: 0.8, z: 0, food: 1 };
  let flips = 0, prev = a.act, ate = false;
  for (let i = 0; i < 30 * 20; i++) {
    a.update(senses(i / 30, { laser: { x: -0.6, z: 0.4 }, bowl }));
    if (a.act !== prev) flips++;
    prev = a.act;
    if (a.act === "eat") ate = true;
  }
  assert.ok(ate, "it got to the bowl");
  assert.ok(flips < 12, `${flips} changes of mind in 20 s`);

  // a ball lying still: it goes over, turns to it and bats it — or gives up after a while
  const b = new CatBrain(voice, { x: 0, z: 0, heading: Math.PI });
  const ball = { x: 0.5, z: 0.2, vx: 0, vz: 0, live: true };
  let batted = false;
  for (let i = 0; i < 30 * 20 && ball.live; i++) {
    b.update(senses(i / 30, { ball }));
    if (b.act === "bat") batted = true;
  }
  assert.ok(batted || !ball.live, "the ball is batted or let go");
});

test("themes: every theme has its colours, its glow in dark and light, and a name in both languages", () => {
  const types = readFileSync(path.join(root, "src/lib/types.ts"), "utf8");
  const ids = [...types.matchAll(/\{ id: "(\w+)", from: "#[0-9a-f]{6}", to: "#[0-9a-f]{6}" \}/g)].map((m) => m[1]);
  for (const id of ["fog", "apricot", "moss", "dusk"]) assert.ok(ids.includes(id), `${id} is offered`);
  const css = readFileSync(path.join(root, "src/app/globals.css"), "utf8");
  const i18n = readFileSync(path.join(root, "src/lib/i18n.ts"), "utf8");
  const deStart = i18n.indexOf("const de: Dict");
  for (const id of ids) {
    assert.ok(i18n.slice(0, deStart).includes(`"theme.${id}":`), `English name for ${id}`);
    assert.ok(i18n.slice(deStart).includes(`"theme.${id}":`), `German name for ${id}`);
    if (id === "sunset") continue; // the default: no attribute
    for (const sel of [`[data-theme="${id}"] {`, `[data-theme="${id}"] .ambient {`, `[data-appearance="light"][data-theme="${id}"] .ambient {`]) {
      assert.ok(css.includes(sel), `${sel} is defined`);
    }
    const block = css.slice(css.indexOf(`[data-theme="${id}"] {`));
    const body = block.slice(0, block.indexOf("}"));
    for (const v of ["--sunset-from", "--sunset-to", "--on-sunset", "--primary:", "--primary-bright", "--accent"]) {
      assert.ok(body.includes(v), `${id} sets ${v}`);
    }
  }
});

test("store selectors never hand back a fresh array or object (that re-renders forever)", () => {
  const { readdirSync, statSync } = require("node:fs");
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.tsx?$/.test(name)) files.push(full);
    }
  };
  walk(path.join(root, "src"));
  const offenders = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/useEmber\(\(s\) => ([^;]*?)\);/g)) {
      const body = m[1];
      // `?? []`, `?? {}`, a spread or a new array/object literal is a new value on every call
      if (/\?\? (\[\]|\{\})|^\(?\{|^\[|\.\.\./.test(body.trim()) || (/\.(filter|map|slice|concat)\(/.test(body) && !/\.length\b|\.some\(|\.every\(|\.includes\(/.test(body))) {
        offenders.push(`${path.relative(root, file)}: ${body.trim().slice(0, 80)}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});

test("learn: the slide's bank adds up, answers read German input, and both roundings count", () => {
  const L = sourceLoader({}, { Intl })("src/lib/learn/controlling.ts");
  const b = L.SLIDE_BANK;
  // Folie 8 and 9
  const euro = Object.fromEntries(L.EURO_STEPS.map((s) => [s.id, L.euroValue(s, b)]));
  assert.deepEqual(euro, { zins: 480, provision: 76, verwaltung: 327, tbe: 229, handel: 19, sonstige: 8, bewertung: 43, be: 213 });
  assert.equal(L.workedSum(L.EURO_STEPS[0].terms(b)), "1.146 + 27 + 3 − 696 = 480");
  // Folie 10, and the 1,11 % reached through the rounded Spannen
  const slide = { bzs: 2.51, prov: 0.4, handel: 0.1, sonst: 0.04, ertrag: 3.05, personal: 1.07, sach: 0.64, bedarf: 1.71, gewinn: 1.34, bewertung: 0.23, netto: 1.12 };
  for (const s of L.PCT_STEPS) assert.ok(L.checkPct(slide[s.id], s, b), `${s.id} ${slide[s.id]}`);
  const netto = L.PCT_STEPS.find((s) => s.id === "netto");
  assert.ok(L.checkPct(1.11, netto, b), "1,34 − 0,23 counts too");
  assert.ok(!L.checkPct(1.1, netto, b) && !L.checkPct(1.13, netto, b));
  assert.equal(L.workedChain(L.PCT_STEPS.find((s) => s.id === "ertrag").chain(b)), "2,51 + 0,40 + 0,10 + 0,04 = 3,05 %");
  // what people type
  assert.equal(L.parseNumber("1.146", "eur"), 1146);
  assert.equal(L.parseNumber("1146,0", "eur"), 1146);
  assert.equal(L.parseNumber("−5", "eur"), -5);
  assert.equal(L.parseNumber("2,51 %", "pct"), 2.51);
  assert.equal(L.parseNumber("2.51", "pct"), 2.51);
  assert.equal(L.parseNumber("abc", "eur"), null);
  assert.equal(L.parseNumber("", "pct"), null);
  // generated exercises: deterministic, whole numbers, a plausible result, nothing to round in the depreciation
  for (let seed = 1; seed <= 300; seed++) {
    const bank = L.makeBank(seed);
    assert.deepEqual(bank, L.makeBank(seed));
    for (const v of Object.values(bank)) assert.ok(Number.isInteger(v) && v >= 0);
    const be = L.betriebsergebnis(bank);
    assert.ok(L.spanne(be, bank) >= 0.3 && L.spanne(be, bank) <= 1.6);
    for (const s of L.PCT_STEPS) assert.ok(L.checkPct(L.round2(L.spanne(s.amount(bank), bank)), s, bank), `${seed} ${s.id}`);
    const a = L.makeAsset(seed);
    assert.ok(a.replacement > a.cost && a.cost % a.taxYears === 0 && a.replacement % a.usefulYears === 0, JSON.stringify(a));
    assert.notEqual(L.kalkulatorischeAfa(a), L.bilanzielleAfa(a));
  }
  // cards: a known bucket each, four different options per question
  const buckets = new Set(L.BUCKETS.map((x) => x.id));
  for (const c of L.SORT_CARDS) assert.ok(buckets.has(c.bucket), c.text);
  const ids = new Set();
  for (const q of L.QUIZ) {
    assert.equal(new Set(q.options).size, 4, q.id);
    assert.ok(!ids.has(q.id), q.id);
    ids.add(q.id);
  }
  // in the navigation, in both languages
  const i18n = readFileSync(path.join(root, "src/lib/i18n.ts"), "utf8");
  const deStart = i18n.indexOf("const de: Dict");
  assert.ok(i18n.slice(0, deStart).includes('"nav.learn":'), "missing English nav.learn");
  assert.ok(i18n.slice(deStart).includes('"nav.learn":'), "missing German nav.learn");
  assert.match(readFileSync(path.join(root, "src/components/shell/nav.ts"), "utf8"), /href: "\/lernen"/);
});

test("learn: Kapitalerträge add up like the Spickzettel, FIFO takes the oldest pieces, new tasks stay sane", () => {
  const K = sourceLoader({}, { Intl })("src/lib/learn/kapitalertraege.ts");
  const values = (steps) => Object.fromEntries(steps.map((s) => [s.id, s.value]));
  // the two examples on the Spickzettel
  assert.deepEqual(values(K.interestSteps(K.SHEET_INTEREST)), { netto: 400, brutto: 554.17, steuern: 154.17, einnahmen: 1554.17, einkuenfte: 554.17 });
  assert.deepEqual(values(K.saleSteps(K.SHEET_SALE)), {
    kurswert: 9000, vspesen: 90, erloes: 8910, kaufwert: 6500, kspesen: 65, ak: 6565, gewinn: 2345, stpfl: 2000, steuern: 527.5, gutschrift: 8382.5,
  });
  assert.equal(K.saleSteps(K.SHEET_SALE).find((s) => s.id === "kaufwert").worked, "100 × 40,00 + 50 × 50,00 = 6.500,00 €");
  // a FSA only partly at this bank: the Einkünfte are less than the taxed gross
  assert.equal(values(K.interestSteps({ credit: 1000, exempt: 600, church: false, married: false })).einkuenfte, 143.29);
  // FIFO
  assert.deepEqual([...K.fifo([{ qty: 80, price: 30 }, { qty: 120, price: 35 }], 100)].map((l) => [l.qty, l.price]), [[80, 30], [20, 35]]);
  assert.deepEqual([...K.fifo([{ qty: 120, price: 25 }, { qty: 80, price: 30 }], 100)].map((l) => [l.qty, l.price]), [[100, 25]]);
  // a gain below the free FSA leaves nothing to tax
  const small = values(K.saleSteps({ lots: [{ qty: 10, price: 100 }, { qty: 10, price: 100 }], sold: 10, price: 110, exemptLeft: 1000, church: true }));
  assert.equal(small.stpfl, 0);
  assert.equal(small.steuern, 0);
  assert.equal(small.gutschrift, small.erloes);
  // a cent or two is a rounding path, three are a mistake
  assert.ok(K.checkMoney(554.16, 554.17) && K.checkMoney(554.19, 554.17));
  assert.ok(!K.checkMoney(554.2, 554.17));
  assert.equal(K.fmtRate(0.26375), "26,375 %");
  assert.equal(K.fmtEur(8382.5), "8.382,50 €");
  // generated tasks: deterministic and plausible
  for (let seed = 1; seed <= 400; seed++) {
    const i = K.makeInterest(seed);
    assert.deepEqual(K.makeInterest(seed), i);
    assert.ok(i.credit > i.exempt && i.exempt <= (i.married ? 2000 : 1000), `interest ${seed}`);
    const iv = values(K.interestSteps(i));
    assert.ok(iv.brutto > iv.netto && iv.einkuenfte >= 0 && iv.einnahmen >= iv.einkuenfte, `interest ${seed}`);
    const t = K.makeSale(seed);
    assert.deepEqual(K.makeSale(seed), t);
    const owned = t.lots.reduce((n, l) => n + l.qty, 0);
    assert.ok(t.sold >= 5 && t.sold <= owned && t.sold % 5 === 0, `sale ${seed}: ${t.sold} of ${owned}`);
    const v = values(K.saleSteps(t));
    assert.ok(v.gewinn > 0 && v.stpfl >= 0 && v.stpfl <= v.gewinn, `sale ${seed}`);
    assert.ok(v.gutschrift <= v.erloes && v.ak > v.kaufwert, `sale ${seed}`);
    for (const x of Object.values(v)) assert.equal(Math.round(x * 100) / 100, x, `sale ${seed}: whole cents`);
  }
});

test("learn packs: every topic is well-formed, so progress can hang on its ids", () => {
  const { PACKS } = sourceLoader({}, { Intl })("src/lib/learn/packs/index.ts");
  const KEY = /^[a-z0-9-]{1,60}:[A-Za-z0-9_-]{1,80}$/; // the key cleanProgress keeps
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const packIds = new Set();
  assert.ok(PACKS.length >= 1);
  for (const p of PACKS) {
    assert.ok(/^[a-z0-9-]+$/.test(p.id) && !["heute"].includes(p.id), `pack id ${p.id}`);
    assert.ok(!packIds.has(p.id), `duplicate pack ${p.id}`);
    packIds.add(p.id);
    assert.ok(p.title && p.subject && p.blurb, `${p.id}: title, subject, blurb`);
    assert.match(p.added, day);
    if (p.examDate !== undefined) assert.match(p.examDate, day);
    assert.ok((p.summary ?? "").trim() || p.sheet, `${p.id}: a Spickzettel`);
    assert.ok(p.cards.length >= 5, `${p.id}: at least five cards`);
    const ids = new Set();
    for (const c of p.cards) {
      assert.ok(KEY.test(`${p.id}:${c.id}`) && !ids.has(c.id), `${p.id} card ${c.id}`);
      ids.add(c.id);
      assert.ok(c.front.trim() && c.back.trim(), `${p.id} card ${c.id} sides`);
    }
    const qids = new Set();
    for (const q of p.quiz) {
      assert.ok(KEY.test(`${p.id}:${q.id}`) && !qids.has(q.id), `${p.id} question ${q.id}`);
      qids.add(q.id);
      assert.equal(q.options.length, 4, `${p.id} ${q.id}`);
      assert.equal(new Set(q.options.map((o) => o.trim().toLowerCase())).size, 4, `${p.id} ${q.id}: four different answers`);
      assert.ok(q.prompt.trim() && q.options.every((o) => o.trim()), `${p.id} ${q.id}`);
    }
    if (p.sort) {
      const buckets = new Set(p.sort.buckets.map((b) => b.id));
      const sids = new Set();
      for (const it of p.sort.items) {
        assert.ok(buckets.has(it.bucket), `${p.id} sort ${it.text}`);
        assert.ok(!sids.has(it.id), `${p.id} sort id ${it.id}`);
        sids.add(it.id);
      }
    }
    for (const m of p.modes ?? []) assert.ok(["rechnen", "abrechnung"].includes(m.id), `${p.id}: unknown mode ${m.id}`);
  }
});

test("learn plan: cards come back on time, before an Arbeit, and progress survives junk", () => {
  const S = sourceLoader()("src/lib/learn/srs.ts");
  const P = sourceLoader()("src/lib/learn/progress.ts");
  const t0 = "2026-12-01";
  // a card known again and again: 1, 3, 8, then 20 days
  let c = S.review(undefined, 2, t0);
  assert.equal(c.interval, 1);
  assert.equal(c.due, "2026-12-02");
  assert.equal(S.stageOf(c), "lernen");
  c = S.review(c, 2, "2026-12-02");
  assert.equal(c.interval, 3);
  assert.equal(S.stageOf(c), "gefestigt");
  c = S.review(c, 2, "2026-12-05");
  assert.equal(c.interval, 8);
  c = S.review(c, 2, "2026-12-13");
  assert.equal(c.interval, 20);
  assert.equal(S.stageOf(c), "sitzt");
  // forgotten: starts over, today, counted as a lapse, ease drops
  const lost = S.review(c, 0, "2027-01-02");
  assert.equal(lost.interval, 0);
  assert.equal(lost.due, "2027-01-02");
  assert.equal(lost.lapses, 1);
  assert.ok(lost.ease < c.ease);
  assert.equal(S.review(undefined, 0, t0).lapses, 0, "a new card is not a lapse");
  // hard grows slower than known
  assert.ok(S.review(c, 1, "2027-01-02").interval < S.review(c, 2, "2027-01-02").interval);
  // an Arbeit in five days: back the day before, at the latest
  assert.equal(S.review(c, 2, t0, "2026-12-06").due, "2026-12-05");
  assert.equal(S.review(c, 2, t0, "2026-12-02").due, "2026-12-02", "never earlier than tomorrow");
  assert.equal(S.review(c, 2, t0, "2026-11-20").interval, 50, "a past Arbeit changes nothing");
  assert.equal(S.nextLabel(undefined, 0, t0), "gleich nochmal");
  assert.equal(S.nextLabel(undefined, 2, t0), "morgen");
  // a session: overdue first, then the new ones up to the limit
  const pack = { id: "p", cards: [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }, { id: "e" }], quiz: [] };
  const progress = { ...P.emptyProgress(), cards: { "p:a": { ...c, due: "2026-11-30" }, "p:b": { ...c, due: "2026-11-20" }, "p:c": { ...c, due: "2026-12-09" } } };
  assert.deepEqual([...S.buildSession([pack], progress, t0, { fresh: 1 }).map((x) => x.card.id)], ["b", "a", "d"]);
  const stats = S.packStats(pack, progress, t0);
  assert.equal(stats.due, 2);
  assert.equal(stats.stages.neu, 2);
  // streak: today counts once done, until then yesterday's run holds
  const days = { "2026-11-29": { answers: 3, correct: 2 }, "2026-11-30": { answers: 1, correct: 1 } };
  assert.equal(S.streak(days, t0), 2);
  assert.equal(S.streak({ ...days, [t0]: { answers: 5, correct: 5 } }, t0), 3);
  assert.equal(S.streak(days, "2026-12-03"), 0);
  // IHK scale
  assert.equal(S.ihkGrade(23, 25).grade, 1);
  assert.equal(S.ihkGrade(22, 24).grade, 2, "91.7 % is below 92");
  assert.equal(S.ihkGrade(5, 10).grade, 4);
  assert.equal(S.ihkGrade(2, 7).grade, 6);
  assert.equal(S.ihkGrade(0, 0).grade, 6);
  // progress from anywhere: junk out, the rest kept
  const clean = P.cleanProgress({
    cards: { "p:a": { interval: 3, ease: 9, due: "2026-12-04", reps: 2 }, "kaputt": { due: "2026-12-04" }, "p:b": { due: "morgen" } },
    quiz: { "p:q1": { right: 2, wrong: -1, lastRight: "ja" } },
    days: { "2026-12-01": { answers: 4, correct: 9 }, "nie": { answers: 1 } },
    goal: 4,
    exams: { p: "", q: "2026-12-10", "Böse": "2026-12-10", r: "bald" },
    tests: [{ packId: "p", date: "2026-12-01", right: 9, total: 8, grade: 9 }, { packId: "p", date: "x", total: 3 }],
  });
  assert.deepEqual(Object.keys(clean.cards), ["p:a"]);
  assert.equal(clean.cards["p:a"].ease, 2.8);
  assert.deepEqual({ ...clean.quiz["p:q1"] }, { right: 2, wrong: 0, lastRight: false, last: "" });
  assert.deepEqual({ ...clean.days["2026-12-01"] }, { answers: 4, correct: 4 });
  assert.equal(clean.goal, 20);
  assert.deepEqual({ ...clean.exams }, { p: "", q: "2026-12-10" });
  assert.equal(clean.tests.length, 1);
  assert.equal(clean.tests[0].right, 8);
  assert.equal(clean.tests[0].grade, 6);
  assert.deepEqual({ ...P.cleanProgress("kaputt") }, { ...P.emptyProgress() });
});

test("learn store: answers move the plan and count for the day, a reset forgets one topic, sync is cleaned", () => {
  const { useEmber } = sourceLoader({}, { window: {} })("src/lib/store.ts");
  const s = () => useEmber.getState();
  assert.deepEqual(Object.keys(s().learn.cards), []);
  s().reviewLearnCard("controlling", "tbe", 2);
  s().reviewLearnCard("controlling", "be", 0);
  s().answerLearnQuiz("controlling", "tbe", true);
  s().noteLearnAnswer(false);
  s().finishLearnTest("controlling", [{ id: "be", right: false }, { id: "gbk", right: true }], 4);
  const L = s().learn;
  assert.equal(L.cards["controlling:tbe"].interval, 1);
  assert.equal(L.cards["controlling:be"].interval, 0);
  assert.equal(L.quiz["controlling:tbe"].lastRight, true);
  assert.equal(L.quiz["controlling:be"].wrong, 1);
  const today = Object.keys(L.days)[0];
  assert.deepEqual({ ...L.days[today] }, { answers: 6, correct: 3 });
  assert.equal(L.tests[0].grade, 4);
  s().setLearnGoal(1000);
  assert.equal(s().learn.goal, 300);
  s().setLearnExam("controlling", "2026-12-24");
  assert.equal(s().learn.exams.controlling, "2026-12-24");
  s().resetLearnPack("controlling");
  assert.deepEqual(Object.keys(s().learn.cards), []);
  assert.equal(s().learn.tests.length, 0);
  assert.equal(s().learn.days[today].answers, 6, "the activity log stays");
  s().applyCloudState({ learn: { cards: { "x:y": { due: "2026-12-02", interval: 1 } }, goal: "viel" } });
  assert.deepEqual(Object.keys(s().learn.cards), ["x:y"]);
  assert.equal(s().learn.goal, 20);
  assert.match(readFileSync(path.join(root, "src/lib/cloud.ts"), "utf8"), /learn: s\.learn/);
});

test("pet: the bowl's kibble is not culled away while the bowl is full", () => {
  // three works out an InstancedMesh's culling bounds once, from the
  // instances shown then; from an empty bowl they were empty, and on an iPad
  // the full bowl stayed empty
  const src = readFileSync(path.join(root, "src/components/pet/room.ts"), "utf8");
  const bounds = src.indexOf("this.kibble.computeBoundingSphere()");
  const empty = src.indexOf("this.kibble.count = 0");
  assert.ok(bounds > 0 && empty > bounds, "kibble bounds must be taken from the full bowl, before it is emptied");
});

const supabaseEnv = {
  NEXT_PUBLIC_SUPABASE_URL: "https://project.example",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
};

function post(body, token) {
  return new Request("https://ember.example/api", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: JSON.stringify(body),
  });
}

test("H6: the shared push sender only contacts approved HTTPS services", async () => {
  const requests = [];
  let statusCode;
  const { sendPush } = sourceLoader({
    "web-push": {
      setVapidDetails() {},
      sendNotification: async ({ endpoint }) => {
        requests.push(endpoint);
        if (statusCode) throw { statusCode };
      },
    },
  }, { process: { env: {} }, URL, console: { error() {} } })("src/lib/server/push.ts");
  const send = (endpoint) => sendPush({ endpoint, p256dh: "key", auth: "secret" }, { title: "Test" });

  const allowed = [
    "https://fcm.googleapis.com/push",
    "https://updates.push.services.mozilla.com/push",
    "https://web.push.apple.com/push",
    "https://wns.notify.windows.com/push",
  ];
  for (const url of allowed) assert.equal(await send(url), "sent");
  for (const url of [
    "not a URL",
    "http://fcm.googleapis.com/push",
    "https://localhost/push",
    "https://fcm.googleapis.com:8080/push",
    "https://fcm.googleapis.com.example/push",
    "https://notpush.apple.com/push",
    "https://push.apple.com/push",
    "https://.push.apple.com/push",
    "https://notify.windows.com.example/push",
    "https://fcm.googleapis.com@example.test/push",
    "https://user@fcm.googleapis.com/push",
  ]) assert.equal(await send(url), "failed", url);
  assert.deepEqual(requests, allowed);
  for (const status of [404, 410, 503]) {
    statusCode = status;
    assert.equal(await send(allowed[0]), status === 503 ? "failed" : "gone");
  }
});

test("H6: test push requires a verified token and uses only the user's stored keys", async () => {
  const target = { endpoint: "https://fcm.googleapis.com/device", p256dh: "stored-key", auth: "stored-auth" };
  const rows = [{ ...target, user_id: "alice" }];
  const sent = [];
  const load = sourceLoader({
    "server-only": {},
    "@supabase/supabase-js": {
      createClient: (_url, _key, options) => ({
        auth: { getUser: async (token) => {
          assert.equal(options.global.headers.Authorization, `Bearer ${token}`);
          return { data: { user: token === "alice" || token === "bob" ? { id: token } : null } };
        } },
        from: (table) => {
          assert.equal(table, "push_subscriptions");
          let matches = rows;
          return {
            select() { return this; },
            eq(column, value) { matches = matches.filter((row) => row[column] === value); return this; },
            async maybeSingle() { return { data: matches[0] ?? null }; },
          };
        },
      }),
    },
    "@/lib/server/push": { pushReady: () => true, sendPush: async (row) => { sent.push(row); return "sent"; } },
  }, { process: { env: supabaseEnv } });
  const { POST } = load("src/app/api/push/test/route.ts");
  const body = { endpoint: target.endpoint, keys: { p256dh: "spoofed" } };
  assert.equal((await POST(post(body))).status, 401);
  assert.equal((await POST(post(body, "invalid"))).status, 401);
  assert.equal((await POST(post(body, "bob"))).status, 404);
  assert.deepEqual(sent, []);
  assert.equal((await POST(post(body, "alice"))).status, 200);
  assert.equal(sent[0].p256dh, target.p256dh);
  assert.equal(sent[0].auth, target.auth);
});

test("M4: each AI POST verifies the token, limits the verified user and allows local mode", async () => {
  let now = Date.UTC(2026, 11, 4);
  const env = { ...supabaseEnv, ANTHROPIC_API_KEY: "configured", SUPABASE_SERVICE_ROLE_KEY: "service-key" };
  const rpc = mockAiRateLimitRpc(() => now);
  let calls = 0;
  const reply = (text) => async () => { calls++; return { content: [{ type: "text", text }] }; };
  const load = sourceLoader({
    "server-only": {},
    "@anthropic-ai/sdk": { default: class {
      messages = { create: reply("Test response") };
      beta = { messages: { create: reply('{"items":[]}') } };
    } },
    "@supabase/supabase-js": {
      createClient: (_url, key) => key === env.SUPABASE_SERVICE_ROLE_KEY ? { rpc } : ({ auth: { getUser: async (token) => {
        const id = { alice: "u1", "alice-refreshed": "u1", bob: "u2" }[token];
        return { data: { user: id ? { id } : null } };
      } } }),
    },
    "./cloud": { supabase: async () => ({ auth: { getSession: async () => ({ data: { session: { access_token: "alice" } } }) } }) },
  }, { process: { env }, Date: class extends Date { static now() { return now; } } });
  const routes = [
    [load("src/app/api/ai/route.ts"), { kind: "summarize", body: "Mail" }],
    [load("src/app/api/ai/briefing/route.ts"), { lang: "en" }],
    [load("src/app/api/ai/nutrition/route.ts"), { text: "Toast" }],
  ];
  const { authenticatedJsonHeaders } = load("src/lib/auth-headers.ts");
  assert.equal((await authenticatedJsonHeaders()).Authorization, "Bearer alice");
  for (const [route, body] of routes) {
    const denied = await route.POST(post(body));
    assert.equal(denied.status, 401);
    assert.deepEqual(await denied.json(), { error: "unauthorized", message: "Sign in to use AI." });
    assert.equal((await route.POST(post(body, "invalid"))).status, 401);
  }
  assert.equal(calls, 0);
  for (let i = 0; i < 10; i++) {
    const [route, body] = routes[i % routes.length];
    assert.equal((await route.POST(post(body, "alice"))).status, 200);
  }
  for (const [route, body] of routes) {
    const limited = await route.POST(post(body, "alice-refreshed"));
    assert.equal(limited.status, 429);
    assert.equal((await limited.json()).error, "rate_limited");
    assert.equal(limited.headers.get("Retry-After"), "60");
  }
  assert.equal(calls, 10);

  const [mail, body] = routes[0];
  assert.equal((await mail.POST(post(body, "bob"))).status, 200);
  now += 60_000;
  assert.equal((await mail.POST(post(body, "alice"))).status, 200);

  delete env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const misconfigured = await mail.POST(post(body));
  assert.equal(misconfigured.status, 503);
  assert.equal((await misconfigured.json()).error, "auth_not_configured");
  delete env.NEXT_PUBLIC_SUPABASE_URL;
  delete env.SUPABASE_SERVICE_ROLE_KEY;
  for (const [route, payload] of routes) {
    assert.equal((await route.POST(post(payload))).status, 200);
  }
});

test("M3: callback exchanges only a fresh matching bank state and consumes it on success", async () => {
  const now = Date.UTC(2026, 11, 4, 12);
  let cookie;
  let calls = 0;
  const load = sourceLoader({
    "server-only": {},
    "node:crypto": { sign: () => Buffer.from("signature") },
    "./session": {
      BANK_SESSION: "bank",
      appUrl: () => "https://ember.example",
      readSession: async () => cookie,
      writeSession: async (_name, data) => { cookie = JSON.parse(JSON.stringify(data)); },
    },
    "@/lib/server/session": { appUrl: () => "https://ember.example" },
  }, {
    Buffer, URL, Date: class extends Date { static now() { return now; } },
    process: { env: { ENABLEBANKING_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----" } },
    fetch: async (url, req) => {
      assert.match(url, /\/sessions$/);
      assert.equal(JSON.parse(req.body).code, "bank-code");
      calls++;
      return Response.json({ session_id: "linked", accounts: [{ uid: "account" }] });
    },
  });
  const { GET } = load("src/app/api/bank/callback/route.ts");
  const callback = async (query) => new URL((await GET(new Request(
    `https://ember.example/api/bank/callback?code=bank-code${query}`,
  ))).headers.get("location")).searchParams;
  const refused = "bank_link_not_authorized";
  assert.equal((await callback("&state=expected")).get("error"), refused);
  cookie = { state: "expected", linked: false, connectedAt: new Date(now - 900_000).toISOString() };
  assert.equal((await callback("&state=expected")).get("error"), refused);
  cookie.connectedAt = new Date(now).toISOString();
  assert.equal((await callback("")).get("error"), refused);
  assert.equal((await callback("&state=wrong")).get("error"), refused);
  assert.equal(calls, 0);
  assert.equal(cookie.state, "expected");
  assert.equal((await callback("&state=expected")).get("connected"), "bank");
  assert.equal(cookie.state, undefined);
  assert.equal(cookie.sessionId, "linked");
  assert.equal((await callback("&state=expected")).get("error"), refused);
  assert.equal(calls, 1);
});

test("M7: event reminders cross midnight for future and just-past occurrences", () => {
  const { dayNumber, planNotifications } = sourceLoader()("src/lib/server/reminders.ts");
  const prefs = { eventReminders: true };
  const events = [
    { id: "early", date: "2027-01-01", start: 10, recurrence: "none", reminder: 30 },
    { id: "weekly", date: "2026-12-25", start: 13 * 60, recurrence: "weekly", reminder: 1440 },
    { id: "late", date: "2026-12-31", start: 1435, recurrence: "daily", reminder: 0 },
  ];
  const keys = (date, minutes) => Array.from(planNotifications({ events }, prefs, {
    date, minutes, scalar: dayNumber(date) * 1440 + minutes,
  }), ({ key }) => key);
  assert.deepEqual(keys("2026-12-31", 779), []);
  assert.deepEqual(keys("2026-12-31", 780), ["evtrem-weekly-2027-01-01"]);
  assert.deepEqual(keys("2026-12-31", 1419), ["evtrem-weekly-2027-01-01"]);
  assert.deepEqual(keys("2026-12-31", 1420), ["evtrem-early-2027-01-01", "evtrem-weekly-2027-01-01"]);
  assert.deepEqual(keys("2027-01-01", 5), [
    "evtrem-late-2026-12-31", "evtrem-early-2027-01-01", "evtrem-weekly-2027-01-01",
  ]);
  assert.ok(!keys("2027-01-01", 11).includes("evtrem-late-2026-12-31"));
});

test("M8: only undefined event reminders default to 30 minutes", () => {
  const { dayNumber, planNotifications } = sourceLoader()("src/lib/server/reminders.ts");
  const date = "2026-12-04";
  const event = { date, start: 600, recurrence: "none" };
  const events = [
    { ...event, id: "none", reminder: null },
    { ...event, id: "legacy" },
    { ...event, id: "at-start", reminder: 0 },
  ];
  const keys = (minutes) => Array.from(planNotifications({ events }, { eventReminders: true }, {
    date, minutes, scalar: dayNumber(date) * 1440 + minutes,
  }), ({ key }) => key);
  assert.deepEqual(keys(569), []);
  assert.deepEqual(keys(570), [`evtrem-legacy-${date}`]);
  assert.deepEqual(keys(600), [`evtrem-legacy-${date}`, `evtrem-at-start-${date}`]);
});

function subscriptionPage(devices) {
  let after;
  return {
    gt(column, value) {
      assert.equal(column, "endpoint");
      after = value;
      return this;
    },
    limit(size) {
      return { data: devices.filter((d) => after === undefined || d.endpoint > after).slice(0, size) };
    },
  };
}

test("M9: the cron retries a failed device, keeps successes and removes expired subscriptions", async () => {
  let devices = ["ok"].map((endpoint) => ({ endpoint, user_id: "u", tz: "UTC" }));
  const sent = [];
  const ledger = new Map();
  let release;
  const paused = new Promise((resolve) => { release = resolve; });
  let begin;
  const sending = new Promise((resolve) => { begin = resolve; });
  const sb = {
    rpc: async (name, { p_user_id, p_notification_key, p_delivery_key, p_claim_id }) => {
      assert.equal(name, "claim_push_delivery");
      assert.equal(p_user_id, "u");
      assert.equal(p_notification_key, "reminder");
      if (ledger.has(p_delivery_key)) return { data: false };
      ledger.set(p_delivery_key, { claim_id: p_claim_id, sent_at: null });
      return { data: true };
    },
    from(table) {
      let finish, key;
      return {
        select: () => table === "push_subscriptions" ? {
          order: () => subscriptionPage(devices),
        } : {
          in: () => ({ overrideTypes: () => ({ data: [{ user_id: "u" }] }) }),
        },
        update(row) { finish = () => ledger.set(key, row); return this; },
        delete() { finish = () => ledger.delete(key); return this; },
        eq(column, value) {
          if (table === "push_subscriptions" && column === "endpoint") {
            devices = devices.filter((device) => device.endpoint !== value);
            return {};
          }
          if (column === "key") key = value;
          if (column === "claim_id") {
            assert.equal(ledger.get(key)?.claim_id, value);
            assert.equal(ledger.get(key).sent_at, null);
            finish();
            return {};
          }
          return this;
        },
        or: async () => ({}),
      };
    },
  };
  const { GET } = sourceLoader({
    "@supabase/supabase-js": { createClient: () => sb },
    "@/lib/server/reminders": { dayNumber: () => 0, planNotifications: () => [{ key: "reminder" }] },
    "@/lib/server/push": { pushReady: () => true, sendPush: async ({ endpoint }) => {
      sent.push(endpoint);
      if (endpoint === "ok") { begin(); await paused; }
      if (endpoint === "gone") return "gone";
      if (endpoint === "retry" && sent.filter((value) => value === "retry").length === 1) return "failed";
      return "sent";
    } },
  }, { process: { env: { ...supabaseEnv, CRON_SECRET: "secret", SUPABASE_SERVICE_ROLE_KEY: "service" } } })(
    "src/app/api/cron/push/route.ts",
  );
  const run = async () => (await GET(new Request("https://ember.example/api/cron/push", {
    headers: { Authorization: "Bearer secret" },
  }))).json();
  const first = run();
  await sending;
  assert.equal(ledger.size, 1);
  assert.equal([...ledger.values()][0].sent_at, null);
  assert.equal((await run()).sent, 0, "overlapping run skips the in-flight delivery");
  release();
  assert.equal((await first).sent, 1);
  devices.push(...["retry", "gone"].map((endpoint) => ({ endpoint, user_id: "u", tz: "UTC" })));
  assert.equal((await run()).sent, 0, "transient failure and cleanup do not count as deliveries");
  assert.equal((await run()).sent, 1, "next run retries the failed device");
  assert.equal((await run()).sent, 0, "recorded successes do not send again");
  assert.deepEqual(sent, ["ok", "retry", "gone", "retry"]);
  assert.deepEqual(devices.map(({ endpoint }) => endpoint), ["ok", "retry"]);
  assert.ok([...ledger.values()].every(({ sent_at }) => sent_at));
});

test("M10: the Settings sync runner reports the bank hook's failure", async () => {
  let runAll;
  let syncStates;
  const toasts = [];
  let accountsOk = false;
  const Button = Symbol("Button");
  const jsx = (type, props) => {
    if (type === Button) runAll = props.onClick;
    return null;
  };
  const localStorage = storage();
  const useApi = (url) => ({ data: { connected: url === "/api/bank/status" } });
  const load = sourceLoader({
    react: { useCallback: (fn) => fn, useEffect() {}, useState: (initial) => [
      initial, (next) => {
        if (initial && Object.keys(initial).length === 0 && typeof initial === "object") {
          syncStates = typeof next === "function" ? next(syncStates) : next;
        }
      },
    ] },
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "framer-motion": { motion: { span: "span", ul: "ul" } },
    "@/lib/motion": { DURATION: { fast: 0 } },
    "@/components/ui/Button": { Button },
    "@/components/ui/toast": { toast: (...args) => toasts.push(args) },
    "@/hooks/useApi": { useApi },
    "./useApi": { useApi },
    "@/hooks/useCloudSync": { useCloudStatus: () => ({}) },
    "@/lib/i18n": { useT: () => (key) => key, useLang: () => "en" },
    "@/lib/dates": {},
    "@/lib/store": {},
  }, {
    localStorage,
    fetch: async (url) => url.endsWith("/accounts")
      ? Response.json(accountsOk ? { accounts: [] } : { error: "bank unavailable" }, { status: accountsOk ? 200 : 502 })
      : Response.json({ transactions: [], subscriptions: [], syncedAt: "now" }),
  });
  const { DataSync } = load("src/components/settings/DataSync.tsx");
  DataSync();
  await runAll();
  assert.equal(syncStates.bank.state, "error");
  assert.equal(syncStates.bank.detail, "bank unavailable");
  assert.equal(localStorage.getItem("ember-sync-bank"), null);
  assert.equal(toasts[0][1], "error");

  accountsOk = true;
  await runAll();
  assert.equal(syncStates.bank.state, "done");
  assert.ok(localStorage.getItem("ember-sync-bank"));
  assert.equal(toasts[1][1], "success");
});

test("M5: Finanzguru parses quoted amounts by value and uses file evidence for ambiguous separators", () => {
  const { parseDelimited, parseImport } = sourceLoader()("src/lib/finance/finanzguru.ts");
  const imported = parseImport(parseDelimited([
    "Date,Amount",
    '2026-01-01,"1,234.56"',
    '2026-01-02,"-1.234,56 €"',
    '2026-01-03,"12,5"',
    '2026-01-04,"1,234,567.89"',
    '2026-01-05,"1,234"',
    '2026-01-06,"1.234"',
    '2026-01-07,"12,34.56"',
    '2026-01-08,"1.23.456"',
  ].join("\n")));
  assert.deepEqual(Array.from(imported.rows, (r) => r.amount), [1234.56, 1234.56, 12.5, 1234567.89, 1.23, 1234]);
  assert.equal(imported.rows[1].kind, "expense");
  assert.equal(imported.skipped, 2);

  const english = parseImport(parseDelimited('Date,Amount\n2026-01-01,"1,234.56"\n2026-01-02,"1,234"\n2026-01-03,1.234'));
  assert.deepEqual(Array.from(english.rows, (r) => r.amount), [1234.56, 1234, 1.23]);
});

test("M6: same-day tasks keep the intended day through short months", () => {
  const load = sourceLoader({}, { window: {} });
  const { useEmber } = load("src/lib/store.ts");
  const { nextOccurrence } = load("src/lib/recurrence.ts");
  const repeat = { freq: "monthly", interval: 1, monthly: { mode: "day" } };
  assert.equal(nextOccurrence(repeat, "2027-02-28").date, "2027-03-28");

  const state = () => useEmber.getState();
  state().addTask({ title: "Month end", due: "2027-01-31", repeat });
  for (const due of ["2027-02-28", "2027-03-31", "2027-04-30"]) {
    const current = state().tasks.find((t) => t.status === "todo");
    state().updateTask(current.id, { status: "done" });
    const next = state().tasks.find((t) => t.status === "todo");
    assert.equal(next.due, due);
    assert.equal(next.repeat.monthly.day, 31);
  }
});

test("L1: quick-add reads dotted times without consuming them as dates", () => {
  class FixedDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : [2026, 11, 4, 12]));
    }
  }
  const { parseQuickTask } = sourceLoader({}, { Date: FixedDate })("src/lib/nlp.ts");
  const task = parseQuickTask("Call 14.30");
  assert.deepEqual({ ...task }, { title: "Call", due: "2026-12-04", time: "14:30" });
  for (const token of ["14.3.", "14.03.2027"]) {
    const dated = parseQuickTask(`Call ${token}`);
    assert.deepEqual({ ...dated }, { title: "Call", due: "2027-03-14", time: undefined });
  }
  assert.equal(parseQuickTask("Call 31.04.2027").due, undefined);
});

test("L2: moving an exam earlier pulls existing cards into due counts and sessions", () => {
  const load = sourceLoader({}, { window: {} });
  const { useEmber } = load("src/lib/store.ts");
  const { buildSession, packStats } = load("src/lib/learn/srs.ts");
  const pack = { id: "test-pack", examDate: "2027-01-20", cards: [{ id: "card" }], quiz: [] };
  const state = () => useEmber.getState();
  const key = "test-pack:card";
  useEmber.setState({ learn: {
    ...state().learn,
    cards: { [key]: { due: "2027-01-25", last: "2027-01-01", interval: 24, reps: 3, lapses: 0, ease: 2.5 } },
  } });
  const check = (today, count) => {
    assert.equal(packStats(pack, state().learn, today).due, count);
    assert.deepEqual(Array.from(buildSession([pack], state().learn, today), (item) => item.card.id), count ? ["card"] : []);
  };

  check("2027-01-09", 0);
  state().setLearnExam(pack.id, "2027-01-10");
  check("2027-01-08", 0);
  check("2027-01-09", 1);
  assert.equal(state().learn.cards[key].due, "2027-01-25");
  state().setLearnExam(pack.id, "");
  check("2027-01-09", 0);
});

test("the exam cutoff stops pulling a card forward once reviewed on the eve or exam day", () => {
  const { buildSession, packStats, review } = sourceLoader()("src/lib/learn/srs.ts");
  const exam = "2027-01-10";
  const pack = { id: "pack", examDate: exam, cards: [{ id: "card" }], quiz: [] };
  const before = { due: "2027-01-25", last: "2027-01-01", interval: 24, reps: 3, lapses: 0, ease: 2.5 };
  const check = (today, card, expectedDue) => {
    const progress = { exams: {}, quiz: {}, cards: { "pack:card": card } };
    assert.equal(packStats(pack, progress, today).due, expectedDue);
    assert.equal(buildSession([pack], progress, today).length, expectedDue);
  };
  for (const today of ["2027-01-09", exam]) {
    check(today, before, 1);
    check(today, review(before, 2, today, exam), 0);
    check(today, review(before, 0, today, exam), 1);
  }
  check(exam, { ...before, last: "2027-01-09" }, 0);
});

test("L3: Berlin completions keep their local day when archived", () => {
  const previousTZ = process.env.TZ;
  process.env.TZ = "Europe/Berlin";
  try {
    let now = Date.parse("2027-01-08T23:30:00.000Z");
    class FixedDate extends Date {
      constructor(...args) {
        super(...(args.length ? args : [now]));
      }
      static now() { return now; }
    }
    const load = sourceLoader({}, { Date: FixedDate, window: {} });
    const { completionDayKey, todayKey } = load("src/lib/dates.ts");
    const { useEmber } = load("src/lib/store.ts");
    const state = () => useEmber.getState();
    state().addTask({ title: "After midnight" });
    state().updateTask(state().tasks[0].id, { status: "done" });

    const liveDay = completionDayKey(state().tasks[0].completedAt);
    assert.equal(liveDay, "2027-01-09");
    assert.equal(liveDay, todayKey());
    assert.equal(completionDayKey("invalid"), undefined);
    now += 48 * 3_600_000;
    assert.equal(state().purgeCompletedTasks(), 1);
    assert.deepEqual({ ...state().completionLog }, { [liveDay]: 1 });
  } finally {
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});

// Quick-entry regression for dotted dates and times.
test("quick-add distinguishes dotted times, explicit dates, and invalid values", () => {
  class FixedDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : [2026, 11, 4, 12]));
    }
  }
  const { parseQuickEvent, parseQuickTask } = sourceLoader({}, { Date: FixedDate })("src/lib/nlp.ts");
  const cases = [
    ["Call 10.05", "2026-12-04", 605, "Call"],
    ["Termin 9.12 Uhr", "2026-12-04", 552, "Termin"],
    ["Call um 10.05", "2026-12-04", 605, "Call"],
    ["Call 14.30", "2026-12-04", 870, "Call"],
    ["Arzt 10.05.", "2027-05-10", 540, "Arzt"],
    ["Arzt 10.05.2027", "2027-05-10", 540, "Arzt"],
    ["Arzt 10.05. 9.30", "2027-05-10", 570, "Arzt"],
    ["Arzt 10.05.2027 um 14.30", "2027-05-10", 870, "Arzt"],
    ["Call um 10.05.", "2026-12-04", 605, "Call"],
    ["Call at 10.05.", "2026-12-04", 605, "Call"],
    ["Termin 9.12.Uhr", "2026-12-04", 552, "Termin"],
    ["Termin 9.12. Uhr", "2026-12-04", 552, "Termin"],
    ["Arzt am 10.05.", "2027-05-10", 540, "Arzt"],
    ["Arzt am 10.05", "2027-05-10", 540, "Arzt"],
    ["Arzt am 10.05 um 9.30", "2027-05-10", 570, "Arzt"],
    ["Dentist on 10.05.", "2027-05-10", 540, "Dentist"],
    ["Test 25.70 heute", "2026-12-04", 540, "Test 25.70"],
    ["Test 24.00 9.30", "2026-12-04", 570, "Test 24.00"],
    ["Call morgen 14:30 90min", "2026-12-05", 870, "Call", 90],
    ["Call monday 2pm 2h", "2026-12-07", 840, "Call", 120],
    ["Call um 9", "2026-12-04", 540, "Call"],
    ["Call at 9", "2026-12-04", 540, "Call"],
  ];
  for (const [input, date, start, title, duration = 60] of cases) {
    assert.deepEqual({ ...parseQuickEvent(input) }, { date, start, title, end: start + duration }, input);
  }
  assert.equal(parseQuickEvent("Test 25.70"), null);
  assert.deepEqual({ ...parseQuickTask("Test 25.70") }, { title: "Test 25.70", due: undefined, time: undefined });
});

// Vault sync resolves encrypted conflicts by entry timestamps and retains recent deletions.
const vaultTestPass = "vault sync test passphrase";
const vaultTestEntry = (id, secret) => ({ id, title: id, category: "notes", username: "", secret });
const vaultTime = (daysAgo) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
const encryptVaultRecords = (f, records) => f.crypto.encryptVault(vaultTestPass, JSON.stringify(records));
const readVaultRecords = async (f) => JSON.parse(await f.crypto.decryptVault(vaultTestPass, JSON.parse(f.crypto.readVaultBlob())));

test("cloud conflicts preserve deletions in both directions and recover newer remote edits on unlock", async (t) => {
  const f = syncFixture({ family: false });
  const conflictKey = 'ember-vault-conflicts:"user"';
  const oldEntries = ["deleted-on-b", "deleted-here", "edited-on-b", "expired-deletion"].map((id) =>
    ({ ...vaultTestEntry(id, "old secret"), updatedAt: vaultTime(100) }),
  );
  const [deletedOnB, deletedHere, editedOnB, expired] = oldEntries;
  const localDeletion = { id: deletedHere.id, deletedAt: vaultTime(2) };
  const remoteDeletion = { id: deletedOnB.id, deletedAt: vaultTime(1) };
  const remoteEdit = { ...editedOnB, secret: "new secret", updatedAt: vaultTime(1) };
  const local = [deletedOnB, localDeletion, editedOnB, { id: expired.id, deletedAt: vaultTime(91) }];
  const remote = [remoteDeletion, deletedHere, remoteEdit, expired];
  const base = { ...f.cloud.emptyCloudData(), vaultBlob: JSON.stringify(await encryptVaultRecords(f, oldEntries)) };
  f.setRemote("user", remoteRow(base, "2026-11-02T11:00:00Z"));
  t.after(f.setup());
  await f.run(0);
  const raw = f.crypto.saveVaultBlob(await encryptVaultRecords(f, local), base.vaultBlob);
  const remoteBlob = JSON.stringify(await encryptVaultRecords(f, remote));
  f.emitRemote("user", remoteRow({ ...base, vaultBlob: remoteBlob }));
  assert.equal(f.crypto.readVaultBlob(), raw);
  assert.deepEqual(JSON.parse(f.localStorage.getItem(conflictKey)), [remoteBlob]);

  const { mergeVaultConflicts } = sourceLoader({ "@/lib/crypto": f.crypto }, { localStorage: f.localStorage })("src/lib/vaultConflicts.ts");
  const result = await mergeVaultConflicts(vaultTestPass, await readVaultRecords(f), raw);
  assert.equal(result.status, "mergedConflict");
  assert.deepEqual(await readVaultRecords(f), [remoteDeletion, localDeletion, remoteEdit]);
  assert.equal(f.localStorage.getItem(conflictKey), null);
  await f.run(2500);
  assert.equal(f.uploads.at(-1).data.vaultBlob, result.raw);
});

test("unlock keeps newer local entries and local ties, and a newer edit beats an older deletion", async () => {
  const f = vaultFixture({ realCrypto: true });
  const { queueVaultConflict } = f.load("src/lib/vaultConflicts.ts");
  const older = vaultTime(2);
  const newer = vaultTime(1);
  const local = [
    { ...vaultTestEntry("local-newer", "local secret"), updatedAt: newer },
    { ...vaultTestEntry("tie", "local secret"), updatedAt: newer },
    { id: "remote-newer", deletedAt: older },
  ];
  const restored = { ...vaultTestEntry("remote-newer", "new secret"), updatedAt: newer };
  const remote = [
    { ...local[0], secret: "old secret", updatedAt: older },
    { id: "tie", deletedAt: newer },
    restored,
  ];
  f.crypto.saveVaultBlob(await encryptVaultRecords(f, local), null);
  queueVaultConflict(JSON.stringify(await encryptVaultRecords(f, remote)));
  f.input(f.gate(), "vault.masterPass").onChange({ target: { value: vaultTestPass } });
  await f.button(f.gate(), "vault.unlock").onClick();
  assert.deepEqual(await readVaultRecords(f), [local[0], local[1], restored]);
});

test("unlock keeps local legacy entries on ties, imports missing ones and honors timestamped edits", async () => {
  const f = vaultFixture({ realCrypto: true });
  const { queueVaultConflict } = f.load("src/lib/vaultConflicts.ts");
  const local = [vaultTestEntry("legacy", "local secret"), vaultTestEntry("dated", "local secret")];
  const missing = vaultTestEntry("missing", "remote secret");
  const edited = { ...local[1], secret: "remote edit", updatedAt: "2000-01-01T00:00:00.000Z" };
  f.crypto.saveVaultBlob(await encryptVaultRecords(f, local), null);
  queueVaultConflict(JSON.stringify(await encryptVaultRecords(f, [
    { ...local[0], secret: "remote secret" }, edited, missing,
  ])));
  f.input(f.gate(), "vault.masterPass").onChange({ target: { value: vaultTestPass } });
  await f.button(f.gate(), "vault.unlock").onClick();
  assert.deepEqual(await readVaultRecords(f), [local[0], edited, missing]);
});

test("the vault hides tombstones, timestamps new entries and prunes expired tombstones on save", async () => {
  const f = vaultFixture({ realCrypto: true });
  const expired = { id: "expired", deletedAt: vaultTime(91) };
  const recent = { id: "recent", deletedAt: vaultTime(89) };
  f.crypto.saveVaultBlob(await encryptVaultRecords(f, [expired, recent]), null);
  f.input(f.gate(), "vault.masterPass").onChange({ target: { value: vaultTestPass } });
  await f.button(f.gate(), "vault.unlock").onClick();
  const empty = () => f.find(f.page(), (node) => node.type === "empty");
  const card = () => f.find(f.page(), (node) => node.type.name === "EntryCard");
  assert.equal(empty().title, "vault.empty");
  assert.equal(card(), undefined);

  f.input(f.addEntry(), "vault.titlePh").onChange({ target: { value: "New entry" } });
  f.input(f.addEntry(), "vault.secretPh").onChange({ target: { value: "new secret" } });
  await f.button(f.addEntry(), "vault.encryptSave").onClick();
  const [entry, ...remaining] = await readVaultRecords(f);
  assert.equal(entry.title, "New entry");
  assert.equal(new Date(entry.updatedAt).toISOString(), entry.updatedAt);
  assert.deepEqual(remaining, [recent]);
  assert.equal(card().entry.id, entry.id);

  await card().onDelete();
  const [deletion, ...retained] = await readVaultRecords(f);
  assert.deepEqual(deletion, { id: entry.id, deletedAt: new Date(deletion.deletedAt).toISOString() });
  assert.ok(Date.parse(deletion.deletedAt) >= Date.parse(entry.updatedAt));
  assert.deepEqual(retained, [recent]);
  assert.equal(empty().title, "vault.empty");
  assert.equal(card(), undefined);
});

// Global AI rate limit
function mockAiRateLimitRpc(now) {
  const counts = new Map();
  return (name, { p_user, p_limit, p_window_seconds }) => {
    assert.equal(name, "consume_ai_request");
    assert.equal(p_limit, 10);
    assert.equal(p_window_seconds, 60);
    const windowMs = p_window_seconds * 1000;
    const windowStart = Math.floor(now() / windowMs) * windowMs;
    const key = `${p_user}:${windowStart}`;
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    return { single: async () => ({
      data: { allowed: count <= p_limit, window_end: new Date(windowStart + windowMs).toISOString() },
      error: null,
    }) };
  };
}

function aiRateLimitFixture() {
  const now = Date.parse("2026-12-04T12:00:15Z");
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    SUPABASE_SERVICE_ROLE_KEY: "service-key",
  };
  const req = new Request("https://example.test/api/ai", { headers: { Authorization: "Bearer test" } });
  const rpc = mockAiRateLimitRpc(() => now);
  const load = (consume = rpc, environment = env) => sourceLoader({
    "server-only": {},
    "next/server": { NextResponse: Response },
    "@supabase/supabase-js": {
      createClient: (url, key) => {
        assert.equal(url, env.NEXT_PUBLIC_SUPABASE_URL);
        if (key === env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
          return { auth: { getUser: async () => ({ data: { user: { id: "ai-user" } } }) } };
        }
        assert.equal(key, env.SUPABASE_SERVICE_ROLE_KEY);
        return { rpc: consume };
      },
    },
  }, {
    process: { env: environment },
    Date: class extends Date { static now() { return now; } },
  })("src/lib/server/ai-access.ts").checkAiAccess;
  return { load, req };
}

test("AI rate limiter allows ten requests and returns 429 with Retry-After on the eleventh", async () => {
  const { load, req } = aiRateLimitFixture();
  const check = load();
  for (let i = 0; i < 10; i++) assert.equal(await check(req), null);
  const denied = await check(req);
  assert.equal(denied.status, 429);
  assert.equal(denied.headers.get("Retry-After"), "45");
  assert.equal((await denied.json()).error, "rate_limited");
});

test("AI access keeps no per-instance counter: two fresh modules count against the same database quota", async () => {
  const source = readFileSync(path.join(root, "src/lib/server/ai-access.ts"), "utf8");
  assert.doesNotMatch(source, /new Map|count\+\+|\.count\s*[+>]/, "no module-level request counter");
  const { load, req } = aiRateLimitFixture();
  const first = load();
  const second = load();
  const results = await Promise.all(Array.from({ length: 11 }, (_, i) => (i % 2 ? first : second)(req)));
  assert.equal(results.filter((response) => response === null).length, 10);
  assert.equal(results.find(Boolean)?.status, 429);
});

test("AI rate limiter returns 503 on RPC errors and transport exceptions", async () => {
  const { load, req } = aiRateLimitFixture();
  for (const single of [
    async () => ({ data: null, error: { message: "Function missing" } }),
    async () => { throw new Error("Database unreachable"); },
  ]) {
    const denied = await load(() => ({ single }))(req);
    assert.equal(denied.status, 503);
    assert.equal((await denied.json()).error, "rate_limit_unavailable");
  }
});

test("AI access still works without Supabase configuration", async () => {
  const { load, req } = aiRateLimitFixture();
  assert.equal(await load(undefined, {})(req), null);
});

test("AI rate limit RPC grants execution only to service_role in upgrades and fresh installs", () => {
  for (const file of ["supabase/upgrades/2026-12-ai-rate-limits.sql", "supabase/schema.sql"]) {
    const sql = readFileSync(path.join(root, file), "utf8");
    assert.match(sql, /revoke execute on function public\.consume_ai_request\(uuid, integer, integer\) from public, anon, authenticated;/i);
    assert.deepEqual(
      [...sql.matchAll(/grant\s+[^;]+?\bon\s+function\s+public\.consume_ai_request\([^)]*\)\s+to\s+([^;]+);/gi)]
        .map((grant) => grant[1].trim()),
      ["service_role"],
    );
  }
});

test("AI clients explain an unavailable rate limiter in plain words", () => {
  const { aiErrorText } = sourceLoader({ "./cloud": { supabase: async () => null } })("src/lib/auth-headers.ts");
  const t = (key) => `t:${key}`;
  assert.equal(aiErrorText({ error: "rate_limit_unavailable" }, t, "fallback"), "t:ai.unavailable");
  assert.equal(aiErrorText({ error: "rate_limited" }, t, "fallback"), "t:ai.rateLimited");
  const i18n = readFileSync(path.join(root, "src/lib/i18n.ts"), "utf8");
  assert.equal(i18n.match(/"ai\.unavailable":/g)?.length, 2, "English and German text");
});

test("AI access with Supabase but without the service key reports a setup error, not a brief outage", async () => {
  const { load, req } = aiRateLimitFixture();
  const check = load(() => { throw new Error("must not call the limiter without a key"); }, {
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
  });
  const denied = await check(req);
  assert.equal(denied.status, 503);
  assert.equal((await denied.json()).error, "auth_not_configured");
});

// AI access with missing or configured Supabase authentication.
function aiAccessFixture(env) {
  const load = sourceLoader({
    "server-only": {},
    "next/server": { NextResponse: Response },
    "@supabase/supabase-js": {
      createClient: () => ({
        auth: {
          getUser: async (token) => ({
            data: { user: token === "valid-token" ? { id: "user" } : null },
          }),
        },
        rpc: () => ({ single: async () => ({
          data: { allowed: true, window_end: new Date(Date.now() + 60_000).toISOString() }, error: null,
        }) }),
      }),
    },
  }, { process: { env } });
  return load("src/lib/server/ai-access.ts").checkAiAccess;
}

test("AI access returns 503 when Supabase is disabled in production", async () => {
  const checkAiAccess = aiAccessFixture({ NODE_ENV: "production" });
  const response = await checkAiAccess(new Request("https://example.test/api/ai", { method: "POST" }));
  assert.equal(response?.status, 503);
  assert.equal((await response.json()).error, "auth_not_configured");
});

test("AI access stays open when Supabase is disabled in development", async () => {
  const checkAiAccess = aiAccessFixture({ NODE_ENV: "development" });
  assert.equal(await checkAiAccess(new Request("https://example.test/api/ai", { method: "POST" })), null);
});

test("AI access still requires a verified session when Supabase is configured", async () => {
  const checkAiAccess = aiAccessFixture({
    NODE_ENV: "production",
    NEXT_PUBLIC_SUPABASE_URL: "https://supabase.example.test",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key",
    SUPABASE_SERVICE_ROLE_KEY: "test-service-key",
  });
  const request = (headers) => new Request("https://example.test/api/ai", { method: "POST", headers });
  assert.equal((await checkAiAccess(request()))?.status, 401);
  assert.equal((await checkAiAccess(request({ authorization: "Bearer invalid-token" })))?.status, 401);
  assert.equal(await checkAiAccess(request({ authorization: "Bearer valid-token" })), null);
});

// Push delivery deduplication across cron runs
test("push dedupe: the schema and upgrade reserve the ledger row without an expiring lease", () => {
  const definition = (file) => readFileSync(path.join(root, file), "utf8")
    .match(/create or replace function public\.claim_push_delivery\([\s\S]*?\$\$;/i)?.[0];
  const upgrade = definition("supabase/upgrades/2026-12-push-dedupe.sql");
  assert.equal(upgrade, definition("supabase/schema.sql"));
  assert.match(upgrade, /insert into public\.push_log \(user_id, key, sent_at, claim_id\)\s+select p_user_id, p_delivery_key, now\(\), p_claim_id/);
  assert.match(upgrade, /on conflict \(user_id, key\) do nothing;/);
});

function pushCronFixture({ send, failFirstUpdate = false, endpoints = ["first"], claimError, stateError, beforePage } = {}) {
  const warnings = [];
  const errors = [];
  const pages = [];
  const batches = [];
  const states = new Map();
  let now = Date.parse("2026-12-04T09:00:00Z");
  let updates = 0;
  const deliveries = [];
  const claims = [];
  const ledger = new Map();
  const task = { id: "task", title: "Reminder", due: "2026-12-04", time: "09:00", reminder: 0 };
  const state = { tasks: [task], settings: { notifications: { digest: false, taskReminders: true } } };
  const devices = endpoints.map((id) => ({
    user_id: "u", endpoint: `https://fcm.googleapis.com/${id}`, tz: "UTC", p256dh: "key", auth: "secret",
  }));
  const subscriptions = [...devices];
  const hasUser = (id) => devices.some((device) => device.user_id === id);
  const sb = {
    async rpc(name, { p_user_id, p_notification_key, p_delivery_key, p_claim_id }) {
      assert.equal(name, "claim_push_delivery");
      assert.ok(hasUser(p_user_id));
      claims.push(p_delivery_key);
      if (claimError) return { error: claimError };
      if (ledger.has(p_notification_key) || ledger.has(p_delivery_key)) return { data: false };
      ledger.set(p_delivery_key, { sent_at: new Date(now).toISOString(), claim_id: p_claim_id });
      return { data: true };
    },
    from(table) {
      if (table === "push_subscriptions") return {
        select: () => ({
          order(column) {
            assert.equal(column, "endpoint");
            let after;
            return {
              gt(field, value) {
                assert.equal(field, "endpoint");
                after = value;
                return this;
              },
              limit(size) {
                assert.equal(size, 1000);
                beforePage?.(pages.length, subscriptions);
                pages.push(after);
                const data = subscriptions
                  .filter((d) => after === undefined || d.endpoint.localeCompare(after) > 0)
                  .sort((a, b) => a.endpoint.localeCompare(b.endpoint))
                  .slice(0, size);
                return { data };
              },
            };
          },
        }),
      };
      if (table === "os_state") return {
        select: (fields) => ({
          in(column, ids) {
            assert.equal(column, "user_id");
            batches.push(ids.length);
            const rows = ids.map((user_id) => {
              assert.ok(hasUser(user_id));
              const data = states.get(user_id) ?? state;
              if (!fields.includes("->")) return { user_id, data };
              return { user_id, tasks: data.tasks, events: data.events, notifications: data.settings?.notifications };
            });
            const result = stateError ? { error: stateError } : { data: rows };
            return { ...result, overrideTypes: () => result };
          },
        }),
      };
      assert.equal(table, "push_log");
      let key;
      let finish;
      return {
        update(row) {
          finish = () => {
            updates++;
            if (failFirstUpdate && updates === 1) return { error: { code: "write_failed" } };
            ledger.set(key, row);
            return {};
          };
          return this;
        },
        delete() {
          finish = () => { ledger.delete(key); return {}; };
          return this;
        },
        eq(column, value) {
          if (column === "user_id") assert.ok(hasUser(value));
          if (column === "key") key = value;
          if (column === "claim_id") {
            if (ledger.get(key)?.claim_id === value) return finish();
            return {};
          }
          return this;
        },
        or: async () => ({}),
      };
    },
  };
  const { GET } = sourceLoader({
    "@supabase/supabase-js": { createClient: () => sb },
    "web-push": {
      setVapidDetails() {},
      async sendNotification({ endpoint }) {
        deliveries.push(endpoint);
        await send?.(deliveries.length);
      },
    },
  }, {
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : [now])); }
      static now() { return now; }
    },
    URL,
    console: { error: (...args) => errors.push(args), warn: (...args) => warnings.push(args) },
    process: { env: {
      ...supabaseEnv, CRON_SECRET: "secret", SUPABASE_SERVICE_ROLE_KEY: "service",
      NEXT_PUBLIC_VAPID_PUBLIC_KEY: "public", VAPID_PRIVATE_KEY: "private",
    } },
  })("src/app/api/cron/push/route.ts");
  return {
    deliveries, ledger, claims, task, devices, states, warnings, errors, pages, batches,
    advance: (minutes) => { now += minutes * 60_000; },
    run: async () => {
      const response = await GET(new Request("https://ember.example/api/cron/push", {
        headers: { Authorization: "Bearer secret" },
      }));
      return { status: response.status, ...(await response.json()) };
    },
  };
}

test("push dedupe: a failed ledger update after acceptance cannot reopen the claim", async () => {
  const cron = pushCronFixture({ failFirstUpdate: true });
  const first = await cron.run();
  assert.equal(first.status, 500);
  assert.equal(first.sent, 1);
  assert.ok([...cron.ledger.values()][0]?.sent_at);
  cron.advance(3);
  assert.equal((await cron.run()).sent, 0, "the previous two-minute lease would have expired");
  assert.equal(cron.deliveries.length, 1);
});

test("push dedupe: parallel runs send once per subscription", async () => {
  let start, resume;
  const sending = new Promise((resolve) => { start = resolve; });
  const paused = new Promise((resolve) => { resume = resolve; });
  const cron = pushCronFixture({ endpoints: ["first", "second"], send: async (attempt) => {
    if (attempt === 1) { start(); await paused; }
  } });
  const first = cron.run();
  await sending;
  const second = await cron.run();
  resume();
  assert.equal(second.sent, 1);
  assert.equal((await first).sent, 1);
  assert.deepEqual(cron.deliveries, ["https://fcm.googleapis.com/first", "https://fcm.googleapis.com/second"]);
});

test("push dedupe: a confirmed push failure allows the next run to retry", async () => {
  const cron = pushCronFixture({ send: (attempt) => {
    if (attempt === 1) throw { statusCode: 503 };
  } });
  assert.equal((await cron.run()).sent, 0);
  assert.equal(cron.ledger.size, 0);
  cron.advance(2);
  assert.equal((await cron.run()).sent, 1);
  assert.equal(cron.deliveries.length, 2);
});

test("push dedupe: equivalent date and time spellings share a delivery key", async () => {
  const cron = pushCronFixture();
  assert.equal((await cron.run()).sent, 1);
  cron.task.due = "2026-12-4";
  cron.task.time = "9:00";
  cron.advance(2);
  assert.equal((await cron.run()).sent, 0);
  assert.equal(cron.claims.length, 2);
  assert.equal(cron.claims[0], cron.claims[1]);
  cron.task.due = "2026-12-05";
  cron.advance(1440);
  assert.equal((await cron.run()).sent, 1);
  assert.notEqual(cron.claims[2], cron.claims[0]);
});

test("push dedupe: a timeout with an unknown outcome keeps the reservation", async () => {
  const cron = pushCronFixture({ send: () => { throw new Error("Socket timeout"); } });
  assert.equal((await cron.run()).sent, 0);
  assert.equal(cron.ledger.size, 1);
  cron.advance(3);
  assert.equal((await cron.run()).sent, 0);
  assert.equal(cron.deliveries.length, 1);
});

test("push sender: unreachable push service may be retried, an unclear outcome may not", async () => {
  let failure;
  const { sendPush } = sourceLoader({
    "web-push": { setVapidDetails() {}, sendNotification: async () => { throw failure; } },
  }, { process: { env: {} }, URL, console: { error() {} } })("src/lib/server/push.ts");
  const send = () => sendPush({ endpoint: "https://fcm.googleapis.com/push", p256dh: "key", auth: "secret" }, { title: "Test" });
  for (const code of ["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED"]) {
    failure = Object.assign(new Error(code), { code });
    assert.equal(await send(), "failed", code);
  }
  for (const error of [Object.assign(new Error("reset"), { code: "ECONNRESET" }), new Error("Socket timeout"), null]) {
    failure = error;
    assert.equal(await send(), "unknown", String(error?.message));
  }
  failure = { statusCode: 500 };
  assert.equal(await send(), "failed");
  failure = { statusCode: 410 };
  assert.equal(await send(), "gone");
});

// Inbox receipts are bounded, reconciled with the source and scoped to the account.
test("inbox receipts retain the newest 500 IDs across hydration and imports", () => {
  const localStorage = storage();
  const ids = Array.from({ length: 502 }, (_, i) => `inbox-${i}`);
  localStorage.setItem("ember-os", JSON.stringify({
    version: 3,
    state: { importedInboxIds: Object.fromEntries(ids.slice(0, -1).map((id) => [id, true])) },
  }));
  const f = syncFixture({ localStorage });
  assert.deepEqual(Object.keys(f.state.importedInboxIds), ids.slice(1, -1));
  f.state.addTask({ title: "Newest task", sharedId: ids.at(-1) });
  assert.deepEqual(Object.keys(f.state.importedInboxIds), ids.slice(2));
  assert.deepEqual(Object.keys(JSON.parse(localStorage.getItem("ember-os")).state.importedInboxIds), ids.slice(2));
});

test("legacy inbox receipts prevent reimport while offered and disappear when cleared", async () => {
  const localStorage = storage();
  localStorage.setItem("ember-os", JSON.stringify({
    version: 3,
    state: { importedInboxIds: ["family-task", "no-longer-offered"] },
  }));
  const f = syncFixture({ localStorage });
  assert.deepEqual(Object.keys(f.state.importedInboxIds), ["family-task", "no-longer-offered"]);
  f.setAcknowledge(async () => { throw new Error("retry later"); });
  const cleanup = f.setup();
  await f.run(0);
  assert.equal(f.state.tasks.length, 0);
  assert.deepEqual(Object.keys(f.state.importedInboxIds), ["family-task"]);
  f.setAcknowledge(async () => {});
  await f.api.cloudSyncNow();
  assert.equal(f.state.tasks.length, 0);
  assert.deepEqual(Object.keys(f.state.importedInboxIds), []);
  cleanup();
});

test("startFresh clears inbox receipts before the new account starts syncing", async () => {
  const f = syncFixture({ family: false });
  const cleanup = f.setup();
  await f.run(0);
  f.useEmber.setState({ importedInboxIds: { "old-account": true } });
  f.signIn("new-user");
  await f.run(0);
  assert.equal(f.api.useCloudStatus.getState().accountChoice?.accountId, "new-user");
  assert.deepEqual(Object.keys(f.state.importedInboxIds), ["old-account"]);
  let receiptsAtUpload;
  f.setBeforePush(async () => {
    receiptsAtUpload = JSON.parse(f.localStorage.getItem("ember-os")).state.importedInboxIds;
  });
  await f.api.startFresh();
  assert.deepEqual(Object.keys(receiptsAtUpload), []);
  assert.deepEqual(Object.keys(f.state.importedInboxIds), []);
  cleanup();
});

function envArrayNames(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest);
  const names = [];
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text.endsWith("_ENV")) {
      let initializer = node.initializer;
      while (initializer && (ts.isAsExpression(initializer) || ts.isSatisfiesExpression(initializer) || ts.isParenthesizedExpression(initializer))) {
        initializer = initializer.expression;
      }
      if (initializer && ts.isArrayLiteralExpression(initializer)) {
        for (const value of initializer.elements) {
          if (ts.isStringLiteralLike(value)) names.push(value.text);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return names;
}

// Docs match the code: no removed modules, a complete .env.example, the real cron interval.
test("Docs: no contacts module, .env.example lists every variable, cron comment matches schedule", () => {
  const read = (file) => readFileSync(path.join(root, file), "utf8");
  const readme = read("README.md");
  const setup = read("SETUP.md");

  // the contacts page was removed (store migration v3); the docs must not promise it
  assert.equal(existsSync(path.join(root, "src/app/contacts")), false);
  for (const [name, text] of [["README.md", readme], ["SETUP.md", setup]]) {
    assert.doesNotMatch(text, /contacts/i, `${name} mentions contacts`);
    assert.doesNotMatch(text, /People API/, `${name} mentions the People API`);
  }
  assert.doesNotMatch(read("src/lib/server/google.ts"), /contacts/);

  // there is no demo seed any more
  assert.equal(existsSync(path.join(root, "src/lib/seed.ts")), false);
  assert.doesNotMatch(readme, /demo data so|seeds itself/i);

  // every route the README lists exists
  for (const [, route] of readme.matchAll(/^\| `(\/[a-z]*)[^`]*` \|/gm)) {
    const dir = route === "/" ? "src/app" : path.join("src/app", route);
    assert.ok(existsSync(path.join(root, dir, "page.tsx")) || existsSync(path.join(root, dir)), `README lists ${route}`);
  }

  // SETUP tells people to copy .env.example: it must exist, be committable and complete
  assert.match(setup, /cp \.env\.example \.env\.local/);
  const example = read(".env.example");
  assert.ok(read(".gitignore").split("\n").includes("!.env.example"));
  const listed = new Set([...example.matchAll(/^([A-Z0-9_]+)=/gm)].map((m) => m[1]));
  const runtime = new Set(["NODE_ENV", "URL", "COMMIT_REF", "NEXT_PUBLIC_APP_REVISION"]);
  const used = new Set();
  const walk = (dir, scanEnvArrays = false) => {
    for (const entry of require("node:fs").readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(rel, scanEnvArrays);
      else if (/\.(?:[cm]?[jt]s|[jt]sx)$/.test(entry.name)) {
        const source = read(rel);
        for (const m of source.matchAll(/process\.env\.([A-Z0-9_]+)/g)) used.add(m[1]);
        if (scanEnvArrays) {
          for (const name of envArrayNames(rel, source)) used.add(name);
        }
      }
    }
  };
  walk("src", true);
  walk("netlify");
  for (const name of used) {
    if (!runtime.has(name)) assert.ok(listed.has(name), `.env.example misses ${name}`);
  }
  // only empty values or harmless placeholders, never a real-looking secret
  for (const [, name, value] of example.matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    if (/KEY|SECRET/.test(name) && !name.endsWith("_PATH")) assert.equal(value, "", `${name} must stay empty`);
  }

  // comments about the push cron must name the interval it really runs at
  const cron = read("netlify/functions/push-cron.mts");
  const minutes = Number(cron.match(/schedule:\s*"\*\/(\d+) \* \* \* \*"/)[1]);
  for (const file of ["netlify/functions/push-cron.mts", "supabase/family.sql", "supabase/schema.sql", "SETUP.md"]) {
    for (const [, n] of read(file).matchAll(/every (\d+) min/g)) {
      assert.equal(Number(n), minutes, `${file} says every ${n} min`);
    }
  }
});

// Dependabot keeps npm, GitHub Actions and Cargo (src-tauri) up to date, weekly.
test("Dependabot watches npm, GitHub Actions and Cargo every week", () => {
  const config = readFileSync(path.join(root, ".github/dependabot.yml"), "utf8");
  assert.match(config, /^version: 2$/m);
  const blocks = config.split(/^\s*- package-ecosystem:\s*/m).slice(1);
  const byEcosystem = Object.fromEntries(blocks.map((block) => [block.split(/\s/)[0], block]));
  for (const [ecosystem, directory] of [["npm", "/"], ["github-actions", "/"], ["cargo", "/src-tauri"]]) {
    const block = byEcosystem[ecosystem];
    assert.ok(block, `${ecosystem} is missing`);
    assert.match(block, new RegExp(`^\\s*directory: ${directory.replace("/", "\\/")}\\s*$`, "m"), `${ecosystem} directory`);
    assert.match(block, /^\s*interval: weekly\s*$/m, `${ecosystem} interval`);
  }
  assert.ok(existsSync(path.join(root, "src-tauri/Cargo.toml")));
  assert.ok(existsSync(path.join(root, "package-lock.json")));
});

// Every SQL file that installs claim_push_delivery installs the same
// reserve-before-send version, so upgrade order cannot bring back expiring claims.
test("push claim SQL: all files install the same non-expiring claim function", () => {
  const files = ["supabase/schema.sql", "supabase/upgrades/2026-12-push-delivery-claims.sql", "supabase/upgrades/2026-12-push-dedupe.sql"];
  const bodies = files.map((file) => {
    const sql = readFileSync(path.join(root, file), "utf8");
    // Only the push cron (service role) may claim deliveries.
    assert.match(sql, /revoke execute on function public\.claim_push_delivery\(uuid, text, text, uuid\) from public, anon, authenticated;/, `${file} revokes claim_push_delivery`);
    assert.match(sql, /grant execute on function public\.claim_push_delivery\(uuid, text, text, uuid\) to service_role;/, `${file} grants it to service_role`);
    if (file.includes("/upgrades/")) {
      // A half-applied upgrade must not stay behind if one statement fails.
      assert.match(sql, /^begin;$/m, `${file} runs in a transaction`);
      assert.match(sql.trimEnd(), /\ncommit;$/, `${file} commits at the end`);
    }
    const match = sql.match(/create or replace function public\.claim_push_delivery\([\s\S]*?\n\$\$;/);
    assert.ok(match, `${file} defines claim_push_delivery`);
    return match[0].replace(/\s+/g, " ");
  });
  for (const body of bodies) {
    assert.equal(body, bodies[0]);
    assert.doesNotMatch(body, /claim_until|interval '2 minutes'/, "no expiring lease");
    assert.match(body, /on conflict \(user_id, key\) do nothing/);
  }
  const old = readFileSync(path.join(root, "supabase/upgrades/2026-12-push-delivery-claims.sql"), "utf8");
  assert.doesNotMatch(old, /Safe to run again/);
});

// Majors the toolchain cannot take yet stay out of Dependabot until it catches up.
test("Dependabot holds back @types/node and eslint majors only", () => {
  const config = readFileSync(path.join(root, ".github/dependabot.yml"), "utf8");
  const npm = config.split(/^\s*- package-ecosystem:\s*/m).find((block) => block.startsWith("npm"));
  for (const name of ['"@types/node"', "eslint"]) {
    const rule = new RegExp(`- dependency-name: ${name.replace(/[/@]/g, "\\$&")}\\s*\\n\\s*update-types: \\["version-update:semver-major"\\]`);
    assert.match(npm, rule, `${name} majors ignored`);
  }
  assert.equal((npm.match(/- dependency-name:/g) ?? []).length, 2, "nothing else is ignored");
  // the reason still holds: Node 20 runtime types, eslint 9
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  assert.match(pkg.devDependencies["@types/node"], /^\^20/);
  assert.match(pkg.devDependencies.eslint, /^\^9/);
});

// Web Push v4 exposes an ESM API with named exports.
test("web-push v4 provides the named exports used by the push sender", async () => {
  const source = readFileSync(path.join(root, "src/lib/server/push.ts"), "utf8");
  const parsed = ts.createSourceFile("push.ts", source, ts.ScriptTarget.Latest, true);
  const imports = parsed.statements.filter((statement) =>
    ts.isImportDeclaration(statement) &&
    ts.isStringLiteral(statement.moduleSpecifier) &&
    statement.moduleSpecifier.text === "web-push"
  );
  assert.equal(imports.length, 1);
  const clause = imports[0].importClause;
  assert.ok(clause && !clause.name && clause.namedBindings && ts.isNamedImports(clause.namedBindings));
  assert.deepEqual(clause.namedBindings.elements.map((element) => element.name.text).sort(), [
    "sendNotification",
    "setVapidDetails",
  ]);

  const manifest = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  assert.equal(manifest.dependencies["web-push"], "^4.0.0");

  const webPush = await import("web-push");
  assert.equal(Object.hasOwn(webPush, "default"), false);
  const { setVapidDetails, sendNotification } = webPush;
  assert.equal(typeof setVapidDetails, "function");
  assert.equal(typeof sendNotification, "function");

  // The real library signs a request with the named exports, called the way push.ts calls them.
  const { publicKey, privateKey } = webPush.generateVAPIDKeys();
  setVapidDetails("mailto:test@example.com", publicKey, privateKey);
  const { createECDH, randomBytes } = await import("node:crypto");
  const browser = createECDH("prime256v1");
  browser.generateKeys();
  const request = webPush.generateRequestDetails(
    { endpoint: "https://fcm.googleapis.com/fcm/send/test", keys: {
      p256dh: browser.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url"),
    } },
    JSON.stringify({ title: "Test" }),
    { TTL: 3600, timeout: 10_000 },
  );
  assert.equal(request.method, "POST");
  assert.match(request.headers.Authorization, /^vapid t=.+, k=/);
  assert.equal(request.headers.TTL, 3600);
});

// One Node major everywhere: Netlify, CI, the desktop build and package.json engines.
test("Node version is pinned to the same major on Netlify, in CI and in package.json", () => {
  const read = (file) => readFileSync(path.join(root, file), "utf8");
  const netlify = read("netlify.toml").match(/^\s*NODE_VERSION\s*=\s*"(\d+)"/m)?.[1];
  assert.ok(netlify, "netlify.toml pins NODE_VERSION");
  for (const workflow of [".github/workflows/ci.yml", ".github/workflows/desktop-release.yml"]) {
    assert.deepEqual([...read(workflow).matchAll(/node-version:\s*(\d+)/g)].map((m) => m[1]), [netlify], workflow);
  }
  assert.equal(JSON.parse(read("package.json")).engines.node, `>=${netlify}`);
  // what the dependencies need must fit the pinned major
  for (const dep of ["web-push", "@supabase/supabase-js", "camera-controls", "next"]) {
    const range = JSON.parse(read(`node_modules/${dep}/package.json`)).engines?.node ?? "";
    // lowest major any "||" branch accepts, e.g. "^20.19.0 || >=22.12.0" -> 20
    const min = Math.min(...range.split("||").map((part) => Number(part.match(/(\d+)/)?.[1] ?? 0)));
    assert.ok(min <= Number(netlify), `${dep} needs node ${range}`);
  }
});

// Desktop: a committed Cargo.lock whose Tauri crates match the npm packages
// (the Tauri CLI refuses mismatched major.minor), and a manual workflow run
// that can never publish a release installed apps would pick up.
test("desktop build is reproducible and a manual run only creates a draft", () => {
  const read = (file) => readFileSync(path.join(root, file), "utf8");
  const lock = read("src-tauri/Cargo.lock");
  const crate = (name) => lock.match(new RegExp(`\\[\\[package\\]\\]\\nname = "${name}"\\nversion = "(\\d+\\.\\d+)\\.`))?.[1];
  const pkg = JSON.parse(read("package.json"));
  const npm = (name) => (pkg.dependencies[name] ?? pkg.devDependencies[name])?.match(/(\d+\.\d+)/)?.[1];
  assert.equal(crate("tauri"), npm("@tauri-apps/api"), "tauri crate vs @tauri-apps/api");
  for (const plugin of ["updater", "notification", "process", "autostart", "opener"]) {
    assert.equal(crate(`tauri-plugin-${plugin}`), npm(`@tauri-apps/plugin-${plugin}`), plugin);
  }
  assert.doesNotMatch(read("src-tauri/.gitignore"), /Cargo\.lock/);

  const workflow = read(".github/workflows/desktop-release.yml");
  assert.match(workflow, /workflow_dispatch/);
  assert.match(workflow, /releaseDraft: \$\{\{ github\.event_name == 'workflow_dispatch' \}\}/);
  assert.match(workflow, /tagName: \$\{\{ github\.event_name == 'workflow_dispatch' && format\('desktop-test-\{0\}', github\.run_number\) \|\| github\.ref_name \}\}/);
});

// eslint-config-next is released together with next; a mismatch lints against the wrong rules.
test("eslint-config-next is pinned to the same version as next", () => {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  assert.match(pkg.dependencies.next, /^\d+\.\d+\.\d+$/, "next is pinned exactly");
  assert.equal(pkg.devDependencies["eslint-config-next"], pkg.dependencies.next);
  const lock = JSON.parse(readFileSync(path.join(root, "package-lock.json"), "utf8")).packages;
  assert.equal(lock["node_modules/next"].version, pkg.dependencies.next);
  assert.equal(lock["node_modules/eslint-config-next"].version, pkg.dependencies.next);
  assert.equal(lock["node_modules/@next/eslint-plugin-next"].version, pkg.dependencies.next);
});

// Next 16.5 rewrites AGENTS.md from `next dev` unless both options are off.
test("next.config keeps Next from rewriting AGENTS.md", () => {
  const config = readFileSync(path.join(root, "next.config.ts"), "utf8");
  assert.match(config, /^\s*agentRules:\s*false,/m);
  assert.match(config, /experimental:\s*\{[^}]*agentUpgrade:\s*false/);
  const agents = readFileSync(path.join(root, "AGENTS.md"), "utf8");
  // Without markers Next neither rewrites nor deletes the hand-written hint.
  assert.doesNotMatch(agents, /nextjs-agent-(rules|upgrade)/, "no Next-managed block");
  assert.match(agents, /node_modules\/next\/dist\/docs\//, "the Next docs hint stays");
});

// Review: quick-entry titles keep location words and drop date/time prefixes.
test("quick-add removes prefixes and treats am as a location word when text follows", () => {
  const DateAtNoon = class extends Date {
    constructor(...args) {
      super(...(args.length ? args : [2026, 11, 4, 12]));
    }
  };
  const { parseQuickTask } = sourceLoader({}, { Date: DateAtNoon })("src/lib/nlp.ts");
  for (const [input, title, due, time] of [
    ["Arzt um 10.05.2027", "Arzt", "2027-05-10", undefined],
    ["Termin am 9.12 Uhr", "Termin", "2026-12-04", "09:12"],
    ["Treffen um 14:30", "Treffen", "2026-12-04", "14:30"],
    ["Arzt am Montag", "Arzt", "2026-12-07", undefined],
    ["Call 9.30 am", "Call", "2026-12-04", "09:30"],
    ["Call 9.30 am Bahnhof", "Call am Bahnhof", "2026-12-04", "09:30"],
    ["Call 12.30 am", "Call", "2026-12-04", "00:30"],
    ["Call 12.30 am Bahnhof", "Call am Bahnhof", "2026-12-04", "12:30"],
    ["Call 2.30 pm outside", "Call outside", "2026-12-04", "14:30"],
  ]) {
    assert.deepEqual({ ...parseQuickTask(input) }, { title, due, time }, input);
  }
});

// Review: a fast device clock is capped at now + 5 minutes, so it cannot win every later merge or keep tombstones forever.
test("vault caps timestamps from a fast clock at now + 5 minutes, on disk too", async () => {
  let now = Date.parse("2026-12-04T12:00:00Z");
  const load = sourceLoader({}, {
    Date: class extends Date { static now() { return now; } },
    localStorage: storage(),
  });
  const crypto = load("src/lib/crypto.ts");
  const { mergeVaultConflicts, pruneVaultTombstones, queueVaultConflict } = load("src/lib/vaultConflicts.ts");
  const iso = (ms) => new Date(ms).toISOString();
  const future = "2099-01-01T00:00:00.000Z";
  const capped = iso(now + 5 * 60_000);
  const merge = async (local, remote) => {
    const raw = crypto.saveVaultBlob(await encryptVaultRecords({ crypto }, local), crypto.readVaultBlob());
    queueVaultConflict(JSON.stringify(await encryptVaultRecords({ crypto }, remote)));
    assert.equal((await mergeVaultConflicts(vaultTestPass, local, raw)).status, "mergedConflict");
    return readVaultRecords({ crypto });
  };

  // a device whose clock runs ahead changes a password: the change itself is kept...
  const older = { ...vaultTestEntry("pw", "old password"), updatedAt: iso(now - 3_600_000) };
  const fast = { ...vaultTestEntry("pw", "new password"), updatedAt: future };
  let saved = await merge([older, { id: "gone", deletedAt: iso(now - 1000) }], [fast, { id: "gone", deletedAt: future }]);
  // ...but saved with the capped time, tombstones included
  assert.deepEqual(saved, [{ ...fast, updatedAt: capped }, { id: "gone", deletedAt: capped }]);

  // ten minutes later a real edit on another device beats it instead of losing for months
  now += 10 * 60_000;
  const later = { ...vaultTestEntry("pw", "later password"), updatedAt: iso(now) };
  saved = await merge(saved, [later]);
  assert.deepEqual(saved[0], later);

  // equal capped times: the local record stays (ties favor local)
  const tieLocal = { ...vaultTestEntry("tie", "local"), updatedAt: future };
  saved = await merge([tieLocal], [{ ...tieLocal, secret: "remote", updatedAt: "2100-01-01T00:00:00.000Z" }]);
  assert.equal(saved[0].secret, "local");

  // a future-dated tombstone still expires 90 days after its capped time
  const tomb = [{ id: "gone", deletedAt: capped }];
  now = Date.parse(capped) + 90 * 86_400_000;
  assert.equal(pruneVaultTombstones(tomb).length, 1);
  now++;
  assert.equal(pruneVaultTombstones(tomb).length, 0);
});

// Review: large family inboxes drain in durable batches and read past the Supabase row cap.
test("family inbox imports and acknowledges all 1200 tasks exactly once across a retry", async (t) => {
  const inbox = Array.from({ length: 1200 }, (_, i) => ({ id: "family-" + i, title: "Task " + i }));
  const f = syncFixture({ inbox });
  const confirmed = [];
  let retry = true;
  f.setAcknowledge(async (ids) => {
    const { tasks, importedInboxIds } = JSON.parse(f.localStorage.getItem("ember-os")).state;
    assert.ok(ids.length <= 200);
    assert.ok(Object.keys(importedInboxIds).length <= 500);
    const saved = new Set(tasks.map((task) => task.sharedId));
    assert.ok(ids.every((id) => saved.has(id) && importedInboxIds[id]));
    if (retry && confirmed.length > 0) {
      retry = false;
      throw new Error("temporary failure");
    }
    confirmed.push(...ids);
  });
  t.after(f.setup());
  await f.run(0);
  assert.ok(confirmed.length > 0 && confirmed.length < inbox.length);
  await f.api.cloudSyncNow();
  await f.api.cloudSyncNow();
  const expected = new Set(inbox.map((row) => row.id));
  assert.equal(confirmed.length, inbox.length);
  assert.deepEqual(new Set(confirmed), expected);
  assert.equal(f.state.tasks.length, inbox.length);
  assert.deepEqual(new Set(f.state.tasks.map((task) => task.sharedId)), expected);
  assert.deepEqual(Object.keys(f.state.importedInboxIds), []);
});

test("family inbox paginates beyond 1000 rows and batches account-scoped deletes", async () => {
  const rows = Array.from({ length: 1200 }, (_, i) => ({ id: String(i).padStart(4, "0") }));
  const removed = [];
  const pages = [];
  let live = rows;
  const eq = (column, value) => assert.deepEqual([column, value], ["user_id", "owner"]);
  const sb = {
    from(table) {
      assert.equal(table, "task_inbox");
      return {
        select: () => {
          let cursor = "";
          const query = {
            eq: (column, value) => { eq(column, value); return query; },
            order: (column) => { assert.equal(column, "id"); return query; },
            gt: (column, id) => { assert.equal(column, "id"); cursor = id; return query; },
            range: async (start, end) => {
              const data = live.filter((row) => row.id > cursor).slice(start, Math.min(end + 1, start + 1000));
              pages.push(data.length);
              // Another device acknowledges some of the earlier rows between reads.
              if (pages.length === 1) live = rows.slice(50);
              return { data, error: null };
            },
          };
          return query;
        },
        delete: () => ({
          eq: (column, value) => {
            eq(column, value);
            return { in: async (field, ids) => {
              assert.equal(field, "id");
              assert.ok(ids.length <= 100);
              removed.push(...ids);
              return { error: null };
            } };
          },
        }),
      };
    },
  };
  const load = sourceLoader({ "@supabase/supabase-js": { createClient: () => sb } }, { process: { env: supabaseEnv } });
  const { readInboxTasks, acknowledgeInboxTasks } = load("src/lib/cloud.ts");
  const pending = Array.from(await readInboxTasks("owner"));
  assert.deepEqual(pending, rows);
  assert.ok(pages.length > 1);

  const ids = pending.map((row) => row.id);
  await acknowledgeInboxTasks("owner", ids, () => true);
  assert.deepEqual(removed, ids);
  removed.length = 0;
  await acknowledgeInboxTasks("owner", ids, () => removed.length === 0);
  assert.ok(removed.length > 0 && removed.length <= 100);
});

// Review: AI probes reflect auth configuration as well as provider keys.
test("AI and nutrition GET probes report environments where POST is configured", async () => {
  const production = { NODE_ENV: "production", ANTHROPIC_API_KEY: "test-key" };
  const scenarios = [
    ["partial Supabase", { ...production, NEXT_PUBLIC_SUPABASE_URL: supabaseEnv.NEXT_PUBLIC_SUPABASE_URL }, false],
    ["disabled in production", production, false],
    ["disabled in development", { ...production, NODE_ENV: "development" }, true],
    ["missing service key", { ...production, ...supabaseEnv }, false],
    ["configured in production", { ...production, ...supabaseEnv, SUPABASE_SERVICE_ROLE_KEY: "service" }, true],
    ["missing provider", { NODE_ENV: "development" }, false],
  ];
  for (const [name, env, configured] of scenarios) {
    const load = sourceLoader({
      "server-only": {},
      "next/server": { NextResponse: Response },
      "@anthropic-ai/sdk": {},
      "@supabase/supabase-js": { createClient: () => assert.fail("GET must not contact Supabase") },
    }, { process: { env } });
    for (const file of ["src/app/api/ai/route.ts", "src/app/api/ai/nutrition/route.ts"]) {
      assert.deepEqual(await (await load(file).GET()).json(), { configured }, name + ": " + file);
    }
  }
});

// Review: env discovery includes variables accessed through named configuration arrays.
test("env scan finds string literals in *_ENV arrays without mistaking arbitrary lists for env names", () => {
  const source = [
    'export const BANK_ENV = ["BANK_ONLY", /* credentials */',
    "  'SHARED_SECRET',",
    "] as const;",
    "const GOOGLE_ENV: string[] = ['GOOGLE_ONLY'];",
    "const OTHER_ENV = ([",
    '  "OTHER_ONLY",',
    "] satisfies string[]);",
    'const ENV_LABELS = ["IGNORED"];',
    'BANK_ENV.map((name) => process.env[name]);',
  ].join("\n");
  assert.deepEqual(envArrayNames("fixture.ts", source), ["BANK_ONLY", "SHARED_SECRET", "GOOGLE_ONLY", "OTHER_ONLY"]);
});

// Review: iCloud compose uses IMAP for drafts and SMTP for delivery.
test("iCloud composes drafts and sends mail with the account address and surfaces transport failures", async () => {
  const session = { email: "sender@icloud.test", password: "app-password" };
  const input = { to: "recipient@example.test", subject: "Hello", body: "Mail text" };
  const expected = { from: session.email, to: input.to, subject: input.subject, text: input.body };
  const raw = Buffer.from("composed message");
  const composed = [], sent = [], appended = [];
  let logouts = 0;
  let appendResult = { destination: "Drafts" };
  let appendFailure, smtpFailure;
  const assertAuth = ({ auth }) => assert.deepEqual({ ...auth }, { user: session.email, pass: session.password });
  const load = sourceLoader({
    "server-only": {},
    "next/server": { NextResponse: Response },
    "./session": { readSession: async () => session },
    imapflow: { ImapFlow: class {
      constructor(options) {
        assert.equal(options.host, "imap.mail.me.com");
        assertAuth(options);
      }
      async connect() {}
      async append(folder, message, flags) {
        appended.push({ folder, message, flags: Array.from(flags) });
        if (appendFailure) throw appendFailure;
        return appendResult;
      }
      async logout() { logouts++; }
    } },
    mailparser: {},
    "nodemailer/lib/mail-composer": { default: class {
      constructor({ from, to, subject, text }) { composed.push({ from, to, subject, text }); }
      compile() { return { build: async () => raw }; }
    } },
    nodemailer: { default: { createTransport: (options) => {
      assert.equal(options.host, "smtp.mail.me.com");
      assertAuth(options);
      return { sendMail: async ({ from, to, subject, text }) => {
        sent.push({ from, to, subject, text });
        if (smtpFailure) throw smtpFailure;
      } };
    } } },
  }, { console: { error() {} } });
  const { sendICloud } = load("src/lib/server/icloud.ts");
  const { POST } = load("src/app/api/icloud/mail/send/route.ts");
  await sendICloud(input, true);
  assert.deepEqual(composed, [expected]);
  assert.deepEqual(appended, [{ folder: "Drafts", message: raw, flags: ["\\Seen", "\\Draft"] }]);
  assert.equal(logouts, 1);
  assert.deepEqual(sent, []);

  await sendICloud(input, false);
  assert.deepEqual(sent, [expected]);
  assert.equal(appended.length, 1);

  appendResult = false;
  const skippedDraft = await POST(post({ input, draft: true }));
  assert.equal(skippedDraft.status, 502);
  assert.deepEqual(await skippedDraft.json(), { error: "iCloud could not save the draft" });

  appendFailure = new Error("mailbox unavailable");
  const rejectedDraft = await POST(post({ input, draft: true }));
  assert.equal(rejectedDraft.status, 502);
  assert.equal((await rejectedDraft.json()).error, "icloud_error");
  assert.equal(logouts, 3);

  smtpFailure = new Error("message rejected");
  const rejectedSend = await POST(post({ input }));
  assert.equal(rejectedSend.status, 502);
  assert.match((await rejectedSend.json()).error, /iCloud SMTP rejected the message:.*message rejected/);
});

// Review: AM/PM suffixes and import notifications after a partial inbox drain.
test("quick-add recognizes attached AM/PM before trailing title words", () => {
  const { parseQuickTask } = sourceLoader()("src/lib/nlp.ts");
  for (const [input, time, title] of [
    ["Call 10am with Bob", "10:00", "Call with Bob"],
    ["Standup 9:30am daily", "09:30", "Standup daily"],
    ["Call 9.30 am Bahnhof", "09:30", "Call am Bahnhof"],
    ["Gym 7 am", "07:00", "Gym"],
    ["Gym 7pm daily", "19:00", "Gym daily"],
    ["Gym 7 pm daily", "19:00", "Gym daily"],
  ]) {
    const task = parseQuickTask(input);
    assert.equal(task?.time, time, input);
    assert.equal(task?.title, title, input);
  }
});

test("family inbox reports the confirmed batch when a later receipt is missing", async (t) => {
  const inbox = Array.from({ length: 201 }, (_, i) => ({ id: "family-" + i, title: "Task " + i }));
  const toasts = [];
  const f = syncFixture({ inbox, toast: (message) => toasts.push(message) });
  const { storage: persistedStorage } = f.useEmber.persist.getOptions();
  f.useEmber.persist.setOptions({
    storage: {
      ...persistedStorage,
      getItem(name) {
        const stored = persistedStorage.getItem(name);
        if (stored && f.acknowledgements.length) {
          delete stored.state.importedInboxIds[inbox.at(-1).id];
        }
        return stored;
      },
    },
  });

  t.after(f.setup());
  await f.run(0);
  assert.deepEqual(f.acknowledgements.map((ids) => ids.length), [200]);
  assert.deepEqual(toasts, ["200 neue Aufgaben von der Familie"]);
});

// Cloud sync audit 1: a legacy timestamp identifies no account.
test("a legacy stamp newer than this account's cloud row never uploads the local data there", async (t) => {
  // account A synced here at 13:00; account B (cloud row from 12:01) signs in
  const f = syncFixture({ family: false });
  f.localStorage.setItem(f.cloud.LAST_SYNC_KEY, "2026-11-02T13:00:00Z");
  f.useEmber.setState({ tasks: [{ id: "a", title: "Private A" }] });
  const row = remoteRow({ ...f.cloud.emptyCloudData(), tasks: [{ id: "b", title: "Private B" }] });
  f.setRemote("user", row);
  t.after(f.setup());
  await f.run(0);
  await f.api.cloudSyncNow();
  await f.run(2500);
  // clean local data: B's cloud replaces it, nothing of A goes up
  assert.ok(f.uploads.every((upload) => upload.data.tasks.every((task) => task.id !== "a")), "A's task never uploaded");
  assert.deepEqual(Array.from(f.state.tasks, (task) => task.id), ["b"]);
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_OWNER_KEY), "user");
  assert.ok(f.uploads.every((upload) => upload.previous === row.updated_at), "only B's own row is written");
});

test("pending legacy edits facing an older cloud row wait for the account question", async (t) => {
  const f = syncFixture({ family: false });
  f.localStorage.setItem(f.cloud.LAST_SYNC_KEY, "2026-11-02T13:00:00Z");
  f.localStorage.setItem(f.cloud.SYNC_DIRTY_KEY, "1");
  f.useEmber.setState({ tasks: [{ id: "a", title: "Private A" }] });
  f.setRemote("user", remoteRow({ ...f.cloud.emptyCloudData(), tasks: [{ id: "b", title: "Private B" }] }));
  t.after(f.setup());
  await f.run(0);
  await f.api.cloudSyncNow();
  await f.run(2500);
  assert.equal(f.uploads.length, 0);
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_OWNER_KEY), null);
  assert.deepEqual(Array.from(f.state.tasks, (task) => task.id), ["a"]);
  assert.deepEqual({ ...f.api.useCloudStatus.getState().accountChoice }, {
    kind: "foreign-local-data", previousAccountId: null, accountId: "user", hasCloudData: true, canMerge: true,
  });
});

test("an empty legacy store loads the cloud even when the old sync stamp is newer", async (t) => {
  const f = syncFixture({ family: false });
  f.localStorage.setItem(f.cloud.LAST_SYNC_KEY, "2026-11-02T13:00:00Z");
  const row = remoteRow({ ...f.cloud.emptyCloudData(), tasks: [{ id: "b", title: "Private B" }] });
  f.setRemote("user", row);
  t.after(f.setup());
  await f.run(0);
  await f.run(2500);
  assert.equal(f.api.useCloudStatus.getState().accountChoice, null);
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_OWNER_KEY), "user");
  assert.equal(f.localStorage.getItem(f.cloud.LAST_SYNC_KEY), row.updated_at);
  assert.deepEqual(Array.from(f.state.tasks, (task) => task.id), ["b"]);
  assert.equal(f.uploads.length, 0);
});

// Cloud sync audit 3: observe edits before the Supabase import resolves.
test("edits during the Supabase import merge with the first newer cloud snapshot", async (t) => {
  const { promise, resolve } = Promise.withResolvers();
  const f = syncFixture({ family: false, clientReady: promise });
  f.localStorage.setItem(f.cloud.SYNC_OWNER_KEY, "user");
  f.localStorage.setItem(f.cloud.LAST_SYNC_KEY, "2026-11-02T10:00:00Z");
  t.after(f.setup());
  await f.run(0);
  f.change();
  await f.run(2500);
  assert.deepEqual(f.counters(), { pulls: 0, claims: 0, pushes: 0 });
  const row = remoteRow({ ...f.cloud.emptyCloudData(), tasks: [{ id: "remote", title: "Remote edit" }] });
  f.setRemote("user", row);
  resolve();
  await f.run(0);
  const titles = ["Local edit", "Remote edit"];
  assert.deepEqual(Array.from(f.state.tasks, (task) => task.title).sort(), titles);
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_DIRTY_KEY), "1");
  await f.run(2500);
  assert.equal(f.uploads.length, 1);
  assert.equal(f.uploads[0].previous, row.updated_at);
  assert.deepEqual(Array.from(f.uploads[0].data.tasks, (task) => task.title).sort(), titles);
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_DIRTY_KEY), null);
});

// Audit 12: IndexedDB transaction aborts and connection lifetime.
function idbFixture(event, startTransaction = () => {}) {
  const connections = [];
  const indexedDB = {
    open(name) {
      const db = {
        name,
        closed: false,
        close() { this.closed = true; },
        transaction() {
          startTransaction(db);
          const store = { put() {}, delete() {}, get: () => ({}), getAll: () => ({}) };
          const tx = { objectStore: () => store, error: null };
          queueMicrotask(() => tx[event]?.());
          return tx;
        },
      };
      connections.push(db);
      const request = { result: db };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  };
  const load = sourceLoader({}, { indexedDB, DOMException });
  return { connections, files: load("src/lib/idb.ts"), media: load("src/lib/vaultMedia.ts") };
}

test("IndexedDB abort alone rejects all blob and media operations", async () => {
  const { files, media } = idbFixture("onabort");
  const operations = [
    files.putBlob("a", new Blob()), files.getBlob("a"), files.deleteBlob("a"),
    media.putMedia({ id: "b" }, new ArrayBuffer(0)), media.listMedia(),
    media.getCipher("b"), media.deleteMedia("b"),
  ];
  await Promise.race([
    Promise.all(operations.map((operation) => assert.rejects(operation, { name: "AbortError" }))),
    new Promise((_, reject) => setImmediate(() => reject(new Error("Pending after abort")))),
  ]);
});

test("IndexedDB reuses each connection until versionchange or close", async () => {
  const { files, media, connections } = idbFixture("oncomplete");
  await files.putBlob("a", new Blob());
  await files.deleteBlob("a");
  await media.putMedia({ id: "b" }, new ArrayBuffer(0));
  await media.deleteMedia("b");
  assert.deepEqual(connections.map((db) => db.name), ["ember-files", "ember-vault-media"]);
  connections[0].onversionchange();
  assert.equal(connections[0].closed, true);
  connections[1].onclose();
  await Promise.all([files.deleteBlob("a"), files.deleteBlob("b"), media.deleteMedia("b")]);
  assert.equal(connections.length, 4);
});

// Audit 9: concurrent Finanzguru imports must converge across devices.
test("cloud merge counts each Finanzguru occurrence once across independent stores", () => {
  const { parseImport } = sourceLoader()("src/lib/finance/finanzguru.ts");
  const { mergeCloudData } = sourceLoader()("src/lib/cloudMerge.ts");
  const table = [
    ["Buchungstag", "Betrag", "Verwendungszweck"],
    ["01.11.2026", "-3,20", "Café"],
    ["01.11.2026", "-3,20", "Café"],
    ["02.11.2026", "-9,99", "Premium"],
  ];
  function device(importBatch) {
    const { useEmber } = sourceLoader({}, { window: {} })("src/lib/store.ts");
    const { rows } = parseImport(table);
    assert.equal(useEmber.getState().importTxns(rows.map((row) => ({ ...row, importBatch }))), 3);
    return { txns: useEmber.getState().txns };
  }
  const a = device("batch-a");
  const b = device("batch-b");
  for (const base of [undefined, { txns: [] }]) {
    const merged = mergeCloudData(a, b, base);
    assert.equal(merged.txns.length, 3);
    assert.equal(merged.txns.filter((row) => row.amount === 3.2).length, 2);
    assert.deepEqual(merged, mergeCloudData(b, a, base));
    assert.deepEqual(merged, mergeCloudData(merged, merged, base));
    assert.deepEqual(merged, mergeCloudData(merged, b, base));
    for (const [i, row] of merged.txns.entries()) {
      assert.equal(row.importKey, a.txns[i].importKey);
      assert.equal(row.id, [a.txns[i].id, b.txns[i].id].sort()[0]);
    }
  }
});

test("cloud merge keeps newer import data, manual IDs and baseline deletions", () => {
  const { mergeCloudData } = sourceLoader()("src/lib/cloudMerge.ts");
  const manual = { id: "fg:a:1", amount: 5 };
  const old = { id: "a", importKey: "fg:a:1", note: "old" };
  const fresh = { ...old, id: "b", note: "new" };
  const a = { txns: [old, manual] };
  const b = { txns: [fresh, manual] };
  for (const merged of [mergeCloudData(a, b, a), mergeCloudData(b, a, a)]) {
    assert.deepEqual(structuredClone(merged.txns), [{ ...fresh, id: "a" }, manual]);
  }
  const deleted = { txns: [manual] };
  const extended = { txns: [...a.txns, { ...manual, id: "other" }] };
  assert.deepEqual(structuredClone(mergeCloudData(deleted, extended, a).txns), extended.txns.slice(1));
});

// Audit 4: malformed family repeat rules must never hang or spawn another task.
test("invalid rules stay one-off through inbox import, completion and direct scheduling", async (t) => {
  const monthly = (fields) => ({ freq: "monthly", interval: 1, monthly: fields });
  const daily = { freq: "daily", interval: 1 };
  const invalid = [
    false, "daily", [], {}, { interval: 1 }, { ...daily, freq: "constructor" },
    ...[0, -1, 0.5, NaN, Infinity, "2"].map((interval) => ({ ...daily, interval })),
    ...["2", [7], [-1], [1.5], ["2"], [null]].map((weekdays) => ({ freq: "weekly", interval: 1, weekdays })),
    monthly({}), monthly({ mode: "other" }), monthly({ mode: "weekday", weekday: 2 }),
    ...[0, 32, "1"].map((day) => monthly({ mode: "day", day })),
    ...[0, 5, "1"].map((nth) => monthly({ mode: "weekday", nth, weekday: 2 })),
    ...[undefined, 7, -1, "2", null, 2.5].map((weekday) => monthly({ mode: "weekday", nth: 1, weekday })),
    monthly({ mode: "weekday", nth: -1, weekday: 7 }),
    ...[null, "forever", {}, { kind: "count", count: 0 }, { kind: "count", count: "2" },
      { kind: "until" }, { kind: "until", date: "2027-02-29" }].map((end) => ({ ...daily, end })),
  ];
  const due = "2027-01-01";
  const inbox = invalid.map((repeat, i) => ({ id: "bad-" + i, title: "Bad", due, recurrence: "daily", repeat }));
  const valid = monthly({ mode: "weekday", nth: -1, weekday: 5 });
  inbox.push({ id: "good", title: "Good", due, repeat: valid });
  const f = syncFixture({ inbox });
  t.after(f.setup());
  await f.run(0);
  const { nextOccurrence, ruleForTask } = sourceLoader()("src/lib/recurrence.ts");
  assert.equal(f.state.tasks.length, inbox.length);
  for (const task of f.state.tasks) {
    if (task.sharedId !== "good") {
      assert.equal(task.repeat, undefined);
      assert.equal(task.recurrence, "none");
    }
    f.state.updateTask(task.id, { status: "done" });
  }
  const pending = f.state.tasks.filter((task) => task.status === "todo");
  assert.equal(pending.length, 1);
  assert.equal(pending[0].due, "2027-02-26");
  for (const repeat of invalid) {
    assert.equal(ruleForTask({ repeat }).freq, "none");
    assert.equal(vm.runInNewContext("nextOccurrence(repeat, due)", { nextOccurrence, repeat, due }, { timeout: 500 }), null);
  }
  assert.equal(nextOccurrence(monthly({ mode: "weekday", nth: 4, weekday: 0 }), due).date, "2027-02-28");
  assert.equal(nextOccurrence({ freq: "weekly", interval: 1, weekdays: [0, 6] }, due).date, "2027-01-02");
  assert.equal(nextOccurrence({ ...daily, end: { kind: "until", date: "2028-02-29" } }, "2028-02-28").date, "2028-02-29");
  // older rules without an interval and long intervals from the picker keep repeating
  assert.equal(nextOccurrence({ freq: "daily" }, due).date, "2027-01-02");
  assert.equal(nextOccurrence({ freq: "daily", interval: null }, due).date, "2027-01-02");
  assert.equal(nextOccurrence({ freq: "daily", interval: 400 }, due).date, "2028-02-05");
  // numbers older pickers stored are rounded down and capped, not dropped
  assert.deepEqual(ruleForTask({ repeat: { ...daily, interval: 1500 } }).interval, 999);
  assert.deepEqual(ruleForTask({ repeat: { ...daily, interval: 1.5 } }).interval, 1);
  assert.equal(JSON.stringify(ruleForTask({ repeat: { ...daily, end: { kind: "count", count: 2.5 } } }).end), '{"kind":"count","count":2}');
});

test("family RPC guards repeat JSON identically on fresh installs and upgrades", () => {
  const definition = (file) => readFileSync(file, "utf8")
    .match(/create or replace function public\.inbox_add_task\([\s\S]*?\$\$;/)[0];
  const rpc = definition("supabase/schema.sql");
  assert.equal(definition("supabase/family.sql"), rpc);
  assert.equal(definition("supabase/upgrades/2026-12-inbox-repeat.sql"), rpc);
  assert.match(rpc, /jsonb_typeof\(task_repeat\) <> 'object'/);
  assert.match(rpc, /octet_length\(task_repeat::text\) > 2048/);
  assert.match(rpc, /coalesce\(task_repeat ->> 'freq', ''\) not in/);
  assert.match(rpc, /task_repeat := null;\s+task_recurrence := 'none';/);
});

// Every rule the repeat picker can save must survive sanitizeRepeatRule, so a
// repeat never disappears silently when the task is saved or reopened.
test("every rule the repeat picker can save passes sanitizeRepeatRule", () => {
  const { sanitizeRepeatRule, clampRepeatNumber, repeatRuleComplete, REPEAT_MAX } = sourceLoader()("src/lib/recurrence.ts");
  const picker = readFileSync(path.join(root, "src/components/tasks/RepeatPicker.tsx"), "utf8");
  // the picker stores typed numbers only through clampRepeatNumber
  assert.equal((picker.match(/clampRepeatNumber\(e\.target\.value\)/g) ?? []).length, 2);
  assert.doesNotMatch(picker, /Number\(e\.target\.value\) \|\| 1/);
  const freqs = [...picker.matchAll(/\{ value: "(\w+)", en:/g)].map((m) => m[1]);
  assert.equal(freqs.length, 8);
  // whatever someone types into "every" / "after … times"
  const typed = ["", "0", "-3", "1", "1.5", "7", "999", "1000", "1500", "1e9", "abc", "  "];
  for (const raw of typed) {
    const n = clampRepeatNumber(raw);
    assert.ok(Number.isInteger(n) && n >= 1 && n <= REPEAT_MAX, `${JSON.stringify(raw)} -> ${n}`);
  }
  const monthly = [undefined, { mode: "day" }, ...[1, 2, 3, 4, -1].flatMap((nth) => [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ mode: "weekday", nth, weekday })))];
  const weekdays = [undefined, [], [1], [0, 6], [0, 1, 2, 3, 4, 5, 6]];
  const ends = [undefined, { kind: "forever" }, { kind: "until", date: "" }, { kind: "until", date: "2027-12-31" },
    ...typed.map((raw) => ({ kind: "count", count: clampRepeatNumber(raw) }))];
  let checked = 0;
  for (const freq of freqs) for (const raw of typed) for (const end of ends) {
    const variants = freq === "weekly" ? weekdays.map((w) => ({ weekdays: w }))
      : freq === "monthly" ? monthly.map((m) => ({ monthly: m })) : [{}];
    for (const extra of variants) {
      const rule = { freq, interval: clampRepeatNumber(raw), end, ...extra };
      if (freq === "none") continue; // saved as "no repeat", never stored as a rule
      if (!repeatRuleComplete(rule)) {
        // "until" without a date: the save buttons stay disabled
        assert.equal(rule.end.kind, "until");
        assert.equal(rule.end.date, "");
        continue;
      }
      const clean = sanitizeRepeatRule(rule);
      assert.ok(clean, JSON.stringify(rule));
      assert.equal(clean.interval, rule.interval);
      checked++;
    }
  }
  assert.ok(checked > 1000);
  // both save paths check the rule and block "until" without a date instead of dropping it
  for (const file of ["src/app/tasks/page.tsx", "src/app/add/[token]/page.tsx"]) {
    const source = readFileSync(path.join(root, file), "utf8");
    assert.match(source, /sanitizeRepeatRule\(repeat\)/, file);
    assert.match(source, /repeatRuleComplete/, file);
    assert.doesNotMatch(source, /repeat\.freq === "none" \? (undefined|null) : repeat,/, file);
  }
});

// Push cron: isolate bad user data and read all subscriptions and reminder states.
test("push cron: invalid timezone uses UTC without logging private data", async () => {
  const cron = pushCronFixture();
  Object.assign(cron.devices[0], { user_id: "12345678-private", tz: "Invalid/private" });
  assert.deepEqual(await cron.run(), { status: 200, users: 1, sent: 1, failed: 0 });
  assert.equal(cron.warnings.length, 1);
  assert.match(cron.warnings.flat().join(" "), /UTC/);
  assert.doesNotMatch(JSON.stringify(cron.warnings), /private|googleapis|secret/);
});

test("push cron: broken tasks and invalid timezone do not block the next user", async () => {
  const cron = pushCronFixture({ endpoints: ["first", "second"] });
  Object.assign(cron.devices[0], { user_id: "12345678-private", tz: "Invalid/private" });
  cron.states.set(cron.devices[0].user_id, { tasks: [null] });
  assert.deepEqual(await cron.run(), { status: 200, users: 2, sent: 1, failed: 1 });
  assert.equal(cron.errors.length, 1);
  assert.doesNotMatch(JSON.stringify(cron.errors), /private|googleapis|secret/);
  assert.deepEqual(cron.deliveries, [cron.devices[1].endpoint]);
});

test("push cron: os_state query errors fail the run", async () => {
  const cron = pushCronFixture({ stateError: { message: "state unavailable" } });
  const result = await cron.run();
  assert.equal(result.status, 500);
  assert.ok(result.error);
  assert.equal(cron.deliveries.length, 0);
});

test("push cron: reads past 1000 subscriptions and batches state queries", async () => {
  const cron = pushCronFixture({ endpoints: Array.from({ length: 1001 }, (_, i) => String(i)) });
  cron.devices.forEach((device, i) => { device.user_id = `user-${i}`; });
  assert.deepEqual(await cron.run(), { status: 200, users: 1001, sent: 1001, failed: 0 });
  assert.deepEqual(cron.pages, [undefined, cron.devices.map((d) => d.endpoint).sort()[999]]);
  assert.deepEqual(cron.batches, [...Array(10).fill(100), 1]);
  assert.deepEqual(cron.deliveries.sort(), cron.devices.map((d) => d.endpoint).sort());
});

test("push cron: deleting an earlier subscription between pages skips no device", async () => {
  const cron = pushCronFixture({
    endpoints: Array.from({ length: 2001 }, (_, i) => String(i).padStart(4, "0")),
    beforePage(index, subscriptions) {
      if (index === 1) subscriptions.shift();
    },
  });
  assert.deepEqual(await cron.run(), { status: 200, users: 1, sent: 2001, failed: 0 });
  assert.deepEqual(cron.pages, [undefined, cron.devices[999].endpoint, cron.devices[1999].endpoint]);
  assert.deepEqual(cron.deliveries.sort(), cron.devices.map((d) => d.endpoint));
});

test("push cron: logs only the failure count and truncated IDs once across batches", async () => {
  const cron = pushCronFixture({ endpoints: Array.from({ length: 101 }, (_, i) => String(i).padStart(3, "0")) });
  cron.devices.forEach((device, i) => { device.user_id = String(i).padStart(8, "0") + "-private"; });
  for (const i of [0, 100]) {
    cron.states.set(cron.devices[i].user_id, { tasks: [{ title: "private content" }, null] });
  }
  assert.deepEqual(await cron.run(), { status: 200, users: 101, sent: 99, failed: 2 });
  assert.deepEqual(cron.errors, [["[push] user processing failed", 2, "00000000, 00000100"]]);
});

test("push cron: a device without a stored zone still uses Europe/Berlin", async () => {
  const cron = pushCronFixture();
  cron.advance(14 * 60 + 30); // Dec 4, 23:30 UTC = Dec 5, 00:30 in Berlin
  Object.assign(cron.task, { due: "2026-12-05", time: "00:30" });
  cron.devices[0].tz = "";
  const result = await cron.run();
  assert.equal(result.status, 200);
  assert.equal(result.failed, 0);
  assert.deepEqual(cron.deliveries, [cron.devices[0].endpoint]);
  assert.equal(cron.warnings.length, 0, "no invalid-zone fallback for a missing zone");
});

test("IndexedDB reopens a stale cached connection once for blobs and ciphertext", async () => {
  for (const access of [
    ({ files }) => files.putBlob("a", new Blob()),
    ({ media }) => media.getCipher("b"),
  ]) {
    const fixture = idbFixture("oncomplete");
    await access(fixture);
    const [stale] = fixture.connections;
    stale.transaction = () => { throw new DOMException("Closed", "InvalidStateError"); };
    await access(fixture);
    assert.equal(fixture.connections.length, 2);
    assert.equal(stale.closed, true);
    assert.equal(fixture.connections[1].name, stale.name);
  }
});

test("IndexedDB propagates the second transaction start error without another retry", async () => {
  const errors = [new DOMException("Closed", "InvalidStateError"), new Error("Retry failed")];
  let attempts = 0;
  const { files, connections } = idbFixture("oncomplete", () => {
    if (attempts < errors.length) throw errors[attempts++];
  });
  await assert.rejects(files.putBlob("a", new Blob()), (error) => error === errors[1]);
  assert.equal(connections.length, 2);
});

test("IndexedDB reopens after close and ignores late events from the old connection", async () => {
  const { files, connections } = idbFixture("oncomplete");
  await files.getBlob("a");
  const [old] = connections;
  old.onclose();
  await files.getBlob("a");
  assert.equal(connections.length, 2);
  old.onversionchange();
  old.onclose();
  await files.getBlob("a");
  assert.equal(connections.length, 2);
});

test("IndexedDB never retries a throwing transaction callback", async () => {
  const { files, connections } = idbFixture("oncomplete");
  const transaction = files.createDatabase("test", () => {});
  let calls = 0;
  const failure = new DOMException("Callback failed", "InvalidStateError");
  await assert.rejects(transaction("store", "readwrite", () => {
    calls++;
    throw failure;
  }), (error) => error === failure);
  assert.equal(calls, 1);
  assert.equal(connections.length, 1);
});

// A missing store leaves the shared IndexedDB connection usable.
test("IndexedDB propagates NotFoundError without closing or retrying", async () => {
  const failure = new DOMException("Unknown store", "NotFoundError");
  const attempts = [];
  const { files, connections } = idbFixture("oncomplete", (db) => {
    attempts.push(db);
    if (attempts.length === 2) throw failure;
  });
  const transaction = files.createDatabase("test", () => {});
  const read = (store) => transaction(store, "readonly", () => {});
  await read("store");
  const [original] = connections;

  await assert.rejects(read("missing"), (error) => error === failure);
  assert.equal(original.closed, false);
  assert.equal(connections.length, 1);
  assert.equal(attempts.length, 2);

  await read("store");
  assert.equal(attempts[2], original);
  assert.equal(connections.length, 1);
});

// Legacy imports can already be duplicated on both sides of a completed sync.
test("identical Finanzguru snapshots are repaired on load and uploaded once at the same sync timestamp", async (t) => {
  const localStorage = storage();
  const winner = { id: "a", importKey: "fg:coffee:1", importBatch: "first", amount: 3.2 };
  const txns = [{ ...winner, id: "z", importBatch: "second" }, winner, { ...winner, id: "m" }];
  localStorage.setItem("ember-os", JSON.stringify({ version: 3, state: { txns } }));
  const f = syncFixture({ family: false, localStorage });
  const row = remoteRow({ ...f.cloud.collectCloudData(), txns });
  f.setRemote("user", row);
  localStorage.setItem(f.cloud.SYNC_OWNER_KEY, "user");
  localStorage.setItem(f.cloud.LAST_SYNC_KEY, row.updated_at);
  assert.deepEqual(structuredClone(f.state.txns), [winner], "offline hydration");
  assert.deepEqual(JSON.parse(localStorage.getItem("ember-os")).state.txns, [winner]);

  const stop = f.setup();
  await f.run(0);
  assert.equal(localStorage.getItem(f.cloud.SYNC_DIRTY_KEY), "1");
  await f.run(2500);
  assert.equal(f.uploads.length, 1);
  assert.equal(f.uploads[0].previous, row.updated_at);
  assert.deepEqual(structuredClone(f.uploads[0].data.txns), [winner]);
  assert.equal(localStorage.getItem(f.cloud.SYNC_DIRTY_KEY), null);
  stop();

  // Force a fresh pull of the actual uploaded row, without a timestamp shortcut.
  localStorage.removeItem(f.cloud.LAST_SYNC_KEY);
  t.after(f.setup());
  await f.run(0);
  await f.run(2500);
  assert.deepEqual(structuredClone(f.state.txns), [winner]);
  assert.equal(f.uploads.length, 1);
});

test("clean devices repair duplicate imports on account adoption and realtime pulls", async (t) => {
  const f = syncFixture({ family: false });
  const winner = { id: "a", importKey: "fg:coffee:1" };
  const data = { ...f.cloud.emptyCloudData(), txns: [winner, { ...winner, id: "z" }] };
  f.setRemote("user", remoteRow(data));
  t.after(f.setup());
  await f.run(0);
  await f.run(2500);
  assert.deepEqual(structuredClone(f.uploads[0].data.txns), [winner]);

  f.emitRemote("user", remoteRow(data, "2026-11-02T12:02:00Z"));
  assert.deepEqual(structuredClone(f.state.txns), [winner]);
  await f.run(2500);
  assert.equal(f.uploads.length, 2);
  assert.deepEqual(structuredClone(f.uploads[1].data.txns), [winner]);
});

test("import cleanup preserves genuine repeated rows and manual transactions and is idempotent", () => {
  const load = sourceLoader();
  const { parseImport } = load("src/lib/finance/finanzguru.ts");
  const { mergeCloudData, cleanCloudImports } = load("src/lib/cloudMerge.ts");
  const { rows } = parseImport([
    ["Buchungstag", "Betrag", "Verwendungszweck"],
    ["01.11.2026", "-3,20", "Café"],
    ["01.11.2026", "-3,20", "Café"],
  ]);
  const first = { ...rows[0], id: "a" };
  const second = { ...rows[1], id: "b" };
  assert.notEqual(first.importKey, second.importKey);
  const manual = { id: first.importKey, amount: 3.2, note: "Café" };
  const expected = [first, manual, second, { ...manual, id: "manual-2" }];
  const data = { txns: [...expected, { ...first, id: "z", note: "duplicate" }] };
  const merged = mergeCloudData(data, structuredClone(data), data);
  assert.deepEqual(structuredClone(merged.txns), expected);
  assert.equal(cleanCloudImports(merged), merged);
  assert.equal(data.txns.length, 5);
  const other = { txns: [{ ...first, id: "m", note: "other" }] };
  assert.deepEqual(structuredClone(mergeCloudData(data, other).txns), expected);
});

// Imported transaction repairs preserve annotations and stay silent in realtime.
test("import duplicates fill empty category and note locally and across devices", () => {
  const load = sourceLoader();
  const { dedupeImportedTxns } = load("src/lib/finance/dedupe.ts");
  const { mergeCloudData } = load("src/lib/cloudMerge.ts");
  const a = { id: "a", importKey: "fg:c:1", kind: "expense", amount: 3, date: "2026-11-01", category: "", note: " " };
  const b = { ...a, id: "b", amount: 4, category: "Dining", note: "Coffee" };
  const expected = [{ ...a, category: b.category, note: b.note }];
  for (const [first, second] of [[a, b], [b, a]]) {
    const rows = dedupeImportedTxns([first, second]);
    assert.deepEqual(structuredClone(rows), expected);
    assert.equal(dedupeImportedTxns(rows), rows);
    const merged = mergeCloudData({ txns: [first] }, { txns: [second] });
    assert.deepEqual(structuredClone(merged.txns), expected);
    const third = { ...b, id: "z", note: "Other" };
    assert.deepEqual(structuredClone(dedupeImportedTxns([third, first, second])), expected);
  }
});

test("realtime import repair uploads silently but announces real changes", async (t) => {
  const toasts = [];
  const f = syncFixture({ family: false, toast: (message) => toasts.push(message) });
  const txn = { id: "a", importKey: "fg:c:1" };
  const data = { ...f.cloud.emptyCloudData(), txns: [txn] };
  f.setRemote("user", remoteRow(data));
  t.after(f.setup());
  await f.run(0);
  const duplicate = { ...data, txns: [txn, { ...txn, id: "z" }] };
  f.emitRemote("user", remoteRow(duplicate, "2026-11-02T12:02:00Z"));
  await f.run(2500);
  assert.deepEqual(structuredClone(f.uploads[0].data.txns), [txn]);
  assert.deepEqual(toasts, []);
  f.emitRemote("user", remoteRow({ ...duplicate, tasks: [{ id: "new", title: "New" }] }, "2026-11-02T12:03:00Z"));
  assert.deepEqual(toasts, ["Synced from another device"]);
});

// Push cron failure reporting on early exit
test("push cron: logs prior user failures once when the ledger becomes unavailable", async () => {
  const cron = pushCronFixture({ endpoints: ["first", "second"], claimError: { code: "offline" } });
  cron.devices[0].user_id = "12345678-private";
  cron.states.set(cron.devices[0].user_id, { tasks: [null] });

  assert.deepEqual(await cron.run(), { status: 500, error: "push ledger unavailable", sent: 0, failed: 1 });
  assert.deepEqual(cron.errors, [
    ["[push] claim failed", "offline"],
    ["[push] user processing failed", 1, "12345678"],
  ]);
});

// M9 subscription pagination
test("M9: the subscription mock excludes the cursor before applying the limit", () => {
  const devices = ["a", "b", "c", "d"].map((endpoint) => ({ endpoint }));
  assert.deepEqual(subscriptionPage(devices).gt("endpoint", "b").limit(1).data, [devices[2]]);
});

async function pendingLegacySync(t, owner = null) {
  const f = syncFixture({ family: false });
  f.localStorage.setItem(f.cloud.LAST_SYNC_KEY, "2026-11-02T10:00:00Z");
  f.localStorage.setItem(f.cloud.SYNC_DIRTY_KEY, "1");
  if (owner !== null) f.localStorage.setItem(f.cloud.SYNC_OWNER_KEY, owner);
  f.useEmber.setState({ tasks: [{ id: "a", title: "Private A" }] });
  f.setRemote("user", remoteRow({
    ...f.cloud.emptyCloudData(), tasks: [{ id: "b", title: "Private B" }],
  }, "2026-11-02T11:00:00Z"));
  t.after(f.setup());
  await f.run(0);
  await f.api.cloudSyncNow();
  await f.run(2500);
  assert.equal(f.uploads.length, 0);
  assert.deepEqual(Array.from(f.state.tasks, (task) => task.id), ["a"]);
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_OWNER_KEY), owner);
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_DIRTY_KEY), "1");
  assert.equal(f.localStorage.getItem(f.cloud.LAST_SYNC_KEY), "2026-11-02T10:00:00Z");
  assert.deepEqual({ ...f.api.useCloudStatus.getState().accountChoice }, {
    kind: "foreign-local-data", previousAccountId: owner, accountId: "user",
    hasCloudData: true, canMerge: owner === null,
  });
  return f;
}

test("pending legacy edits wait for explicit consent before merging with a newer cloud row", async (t) => {
  const f = await pendingLegacySync(t);
  await f.api.mergeLocalData();
  await f.run(2500);
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_OWNER_KEY), "user");
  assert.equal(f.api.useCloudStatus.getState().accountChoice, null);
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_DIRTY_KEY), null);
  assert.deepEqual(Array.from(f.state.tasks, (task) => task.id).sort(), ["a", "b"]);
  assert.equal(f.uploads.length, 1);
  assert.equal(f.uploads[0].uid, "user");
  assert.equal(f.uploads[0].previous, "2026-11-02T11:00:00Z");
  assert.deepEqual(Array.from(f.uploads[0].data.tasks, (task) => task.id).sort(), ["a", "b"]);
});

test("startFresh discards pending legacy edits without uploading them to the newer account", async (t) => {
  const f = await pendingLegacySync(t);
  await f.api.startFresh();
  await f.run(2500);
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_OWNER_KEY), "user");
  assert.equal(f.api.useCloudStatus.getState().accountChoice, null);
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_DIRTY_KEY), null);
  assert.deepEqual(Array.from(f.state.tasks, (task) => task.id), ["b"]);
  assert.equal(f.uploads.length, 0);
});

test("mergeLocalData cannot merge pending edits belonging to a known different account", async (t) => {
  const f = await pendingLegacySync(t, "other");
  const question = f.api.useCloudStatus.getState().accountChoice;
  await f.api.mergeLocalData();
  await f.run(2500);
  assert.equal(f.api.useCloudStatus.getState().accountChoice, question);
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_OWNER_KEY), "other");
  assert.deepEqual(Array.from(f.state.tasks, (task) => task.id), ["a"]);
  assert.equal(f.uploads.length, 0);
});

test("pending changes in an empty unowned store still require a choice and cannot merge into an empty account", async (t) => {
  const f = syncFixture({ family: false });
  f.localStorage.setItem(f.cloud.SYNC_DIRTY_KEY, "1");
  t.after(f.setup());
  await f.run(0);
  await f.api.mergeLocalData();
  await f.run(2500);
  assert.deepEqual({ ...f.api.useCloudStatus.getState().accountChoice }, {
    kind: "foreign-local-data", previousAccountId: null, accountId: "user", hasCloudData: false, canMerge: false,
  });
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_OWNER_KEY), null);
  assert.equal(f.uploads.length, 0);
});

test("explicit merge uses the pre-edit baseline even when the legacy stamp is newer", async (t) => {
  const f = syncFixture({ family: false });
  const deleted = { id: "deleted", title: "Deleted here" };
  f.localStorage.setItem(f.cloud.LAST_SYNC_KEY, "2026-11-02T13:00:00Z");
  f.useEmber.setState({ tasks: [deleted] });
  f.setRemote("user", remoteRow({
    ...f.cloud.emptyCloudData(), tasks: [deleted, { id: "remote", title: "Remote addition" }],
  }));
  t.after(f.setup());
  f.useEmber.setState({ tasks: [] });
  await f.run(0);
  assert.equal(f.api.useCloudStatus.getState().accountChoice?.canMerge, true);
  await f.api.mergeLocalData();
  assert.equal(f.uploads.length, 1);
  assert.deepEqual(Array.from(f.uploads[0].data.tasks, (task) => task.id), ["remote"]);
});

test("mergeLocalData rechecks the owner when its cloud pull finishes", async (t) => {
  const f = await pendingLegacySync(t);
  const { promise, resolve } = Promise.withResolvers();
  f.setPull(() => promise);
  const merging = f.api.mergeLocalData();
  f.localStorage.setItem(f.cloud.SYNC_OWNER_KEY, "other");
  resolve(remoteRow({ ...f.cloud.emptyCloudData(), tasks: [{ id: "b", title: "Private B" }] }));
  await merging;
  await f.run(2500);
  assert.equal(f.uploads.length, 0);
  assert.equal(f.localStorage.getItem(f.cloud.SYNC_OWNER_KEY), "other");
  assert.deepEqual(Array.from(f.state.tasks, (task) => task.id), ["a"]);
  assert.deepEqual({ ...f.api.useCloudStatus.getState().accountChoice }, {
    kind: "foreign-local-data", previousAccountId: "other", accountId: "user", hasCloudData: true, canMerge: false,
  });
});

// Task board: cards move by touch as well as by mouse.
test("board drop targets: the carried card stays put over its own gap and lands between the others", () => {
  const { cardBefore, nearestColumn, edgeStep, sameTarget } = sourceLoader()("src/components/tasks/boardDrop.ts");
  const box = (top, height = 60, left = 0, width = 300) => ({ left, top, right: left + width, bottom: top + height });
  const cards = [{ id: "a", box: box(100) }, { id: "b", box: box(168) }, { id: "c", box: box(236) }];
  assert.equal(cardBefore(cards, 90, "x"), "a", "above every card: first place");
  assert.equal(cardBefore(cards, 125, "x"), "a", "upper half of a card: in front of it");
  assert.equal(cardBefore(cards, 140, "x"), "b", "lower half of a card: behind it");
  assert.equal(cardBefore(cards, 164, "x"), "b", "the gap between two cards");
  assert.equal(cardBefore(cards, 400, "x"), undefined, "below every card: the end");
  // over the carried card itself it keeps its place instead of jumping to the end
  for (const y of [170, 200, 225]) assert.equal(cardBefore(cards, y, "b"), "c");
  assert.equal(cardBefore(cards, 300, "c"), undefined);

  const row = ["backlog", "todo", "doing", "done"].map((id, i) => ({ id, box: box(80, 400, i * 318, 306) }));
  assert.equal(nearestColumn(row, 400, 200).id, "todo", "inside a column");
  assert.equal(nearestColumn(row, 309, 200).id, "backlog", "in the gap, nearer the left column");
  assert.equal(nearestColumn(row, 316, 200).id, "todo", "in the gap, nearer the right column");
  assert.equal(nearestColumn(row, 700, 900).id, "doing", "below the board: the column under the finger");
  const grid = [
    { id: "backlog", box: box(0, 200, 0, 300) }, { id: "todo", box: box(0, 200, 320, 300) },
    { id: "doing", box: box(220, 200, 0, 300) }, { id: "done", box: box(220, 200, 320, 300) },
  ];
  assert.equal(nearestColumn(grid, 500, 300).id, "done", "two rows of columns on a tablet");
  assert.equal(nearestColumn([], 0, 0), undefined);

  assert.equal(edgeStep(0, 56), 0);
  assert.equal(edgeStep(-5, 56), 0);
  assert.ok(edgeStep(10, 56) < edgeStep(40, 56), "faster deeper in the zone");
  assert.equal(edgeStep(56, 56, 14), 14);
  assert.equal(edgeStep(500, 56, 14), 14, "never past the maximum");
  assert.ok(sameTarget({ column: "todo", beforeId: "a" }, { column: "todo", beforeId: "a" }));
  assert.ok(!sameTarget({ column: "todo" }, { column: "todo", beforeId: "a" }));
  assert.ok(!sameTarget(null, { column: "todo" }));
});

test("the task board carries cards by touch, not by HTML drag and drop", () => {
  const page = readFileSync(path.join(root, "src/app/tasks/page.tsx"), "utf8");
  const hook = readFileSync(path.join(root, "src/components/tasks/useBoardDrag.ts"), "utf8");
  // HTML drag and drop never worked by touch on iPhone; it must not come back
  assert.doesNotMatch(page, /\bdraggable\b|onDragStart|onDragOver|dataTransfer/);
  assert.match(page, /useBoardDrag\(scroller,/);
  assert.match(page, /data-board-card=\{task\.id\}/);
  assert.match(page, /data-board-col=\{col\.status\}/);
  // a resting finger lifts the card: no text selection or callout on it
  assert.match(page, /select-none[^"]*\[-webkit-touch-callout:none\]/);
  // the click that ends a carry must not open the card
  assert.match(page, /onClick=\{\(\) => !clickBlocked\(\) && onEdit\(task\)\}/);
  // iOS only lets touchmove be cancelled when a non-passive listener already
  // exists as the touch begins, so it is registered with the board, not later
  const effect = hook.slice(hook.indexOf("root.addEventListener(\"touchstart\""));
  assert.match(effect, /window\.addEventListener\("touchmove", onTouchMove, \{ passive: false \}\)/);
  const onTouchStart = hook.slice(hook.indexOf("const onTouchStart"), hook.indexOf("const onTouchMove"));
  assert.doesNotMatch(onTouchStart, /addEventListener/);
  assert.match(hook, /if \(s\.active && e\.cancelable\) e\.preventDefault\(\);/);
});

test("weekly schedules use the picker's Monday–Sunday week across interval boundaries", () => {
  const { nextOccurrence } = sourceLoader()("src/lib/recurrence.ts");
  const rule = { freq: "weekly", interval: 2, weekdays: [0, 1] };
  assert.equal(nextOccurrence(rule, "2026-12-28").date, "2027-01-03");
  assert.equal(nextOccurrence(rule, "2027-01-03").date, "2027-01-11");
  assert.equal(nextOccurrence({ ...rule, weekdays: [] }, "2027-01-03").date, "2027-01-17");
});

test("the scheduler respects the final count, explicit stop and inclusive end date", () => {
  const { nextOccurrence, ruleForTask } = sourceLoader()("src/lib/recurrence.ts");
  const daily = { freq: "daily", interval: 1 };
  assert.equal(nextOccurrence({ ...daily, end: { kind: "count", count: 1 } }, "2026-12-31"), null);
  const until = { ...daily, end: { kind: "until", date: "2027-01-01" } };
  assert.equal(nextOccurrence(until, "2026-12-31", "23:59").date, "2027-01-01");
  assert.equal(nextOccurrence(until, "2027-01-01"), null);
  assert.equal(ruleForTask({ repeat: { freq: "none", interval: 1 }, recurrence: "daily" }).freq, "none");
  assert.equal(ruleForTask({ recurrence: "daily" }).freq, "daily");
});

function taskStore() {
  return sourceLoader({
    zustand: { create },
    "zustand/middleware": { persist: (initializer) => initializer },
  })("src/lib/store.ts").useEmber;
}

for (const method of ["updateTask", "moveTask"]) {
  test(method + ": reopening and completing a task again preserves a single edited successor", () => {
    const useEmber = taskStore();
    const state = () => useEmber.getState();
    const status = (id, value) => method === "updateTask"
      ? state().updateTask(id, { status: value }) : state().moveTask(id, value);
    state().addTask({ title: "Series", due: "2026-12-31", repeat: {
      freq: "daily", interval: 1, end: { kind: "count", count: 3 },
    } });
    const first = state().tasks[0].id;
    status(first, "done");
    const second = state().tasks.find((task) => task.status === "todo").id;
    state().updateTask(second, { title: "Edited" });
    status(first, "todo");
    status(first, "done");
    assert.equal(state().tasks.length, 2);
    assert.equal(state().tasks.find((task) => task.id === second).title, "Edited");
    status(second, "done");
    const third = state().tasks.find((task) => task.status === "todo");
    assert.equal(third.due, "2027-01-02");
    status(third.id, "done");
    assert.equal(state().tasks.length, 3);
    assert.ok(state().tasks.every((task) => task.status === "done"));
  });
}

test("creating a task already done records its completion and starts the next occurrence", () => {
  const useEmber = taskStore();
  useEmber.getState().addTask({ title: "Done", status: "done", due: "2026-12-31", recurrence: "daily" });
  const { tasks } = useEmber.getState();
  assert.ok(Date.parse(tasks.find((t) => t.status === "done").completedAt));
  assert.equal(tasks.find((t) => t.status === "todo").due, "2027-01-01");
});

test("hourly schedules always advance through Berlin clock changes", () => {
  const previousTZ = process.env.TZ;
  process.env.TZ = "Europe/Berlin";
  try {
    const { nextOccurrence } = sourceLoader()("src/lib/recurrence.ts");
    const hourly = { freq: "hourly", interval: 1 };
    assert.equal(nextOccurrence(hourly, "2026-10-25", "02:30").time, "03:30");
    assert.equal(nextOccurrence(hourly, "2026-03-29", "01:30").time, "03:30");
    const midnight = nextOccurrence(hourly, "2026-12-31", "23:15");
    assert.equal(midnight.date, "2027-01-01");
    assert.equal(midnight.time, "00:15");
  } finally {
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});
