import { useState, type ComponentType } from "react";
import { useParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Checkbox, DropdownMenu, Input, LayerCard, cn, useKumoToastManager } from "@cloudflare/kumo";
import { Skeleton } from "skullet/react";
import { ArrowClockwiseIcon, CaretRightIcon, DatabaseIcon, DotsThreeIcon, HardDrivesIcon, KeyIcon, LinkSimpleIcon, PlayIcon, PlusIcon, TerminalWindowIcon, TrashIcon } from "@phosphor-icons/react";
import { bytes, cf } from "../lib/cf";
import { bindingFor, deleteStore, mergeBindings, patchSettings, storeOfBinding, useAccountId, useProjects, useStores, type Binding, type ScriptSettings, type Store } from "../lib/data";
import { SAMPLE_PROJECTS, SAMPLE_STORES } from "../lib/samples";
import { BusyLabel, ErrorState, IconTile, Page, PageTitle } from "../components/ui";
import { useActions, type StoreType } from "../components/actions";
import { ConsequenceList, FormDialog, Modal, useConfirm } from "../components/dialogs";

const meta: Record<StoreType, { icon: ComponentType<{ size?: number; className?: string }>; desc: string }> = {
  D1: { icon: DatabaseIcon, desc: "SQLite database" },
  R2: { icon: HardDrivesIcon, desc: "Object storage" },
  KV: { icon: KeyIcon, desc: "Key-value" },
};
const catalog = [
  { icon: DatabaseIcon, title: "D1" as const, desc: "Serverless SQL database built on SQLite. 5 GB free." },
  { icon: HardDrivesIcon, title: "R2" as const, desc: "Object storage with zero egress fees. 10 GB free." },
  { icon: KeyIcon, title: "KV" as const, desc: "Global, low-latency key-value storage." },
];

/** Bindings of every Worker, to show which store is used where. */
function useAllBindings() {
  const acc = useAccountId();
  const projects = useProjects().data ?? [];
  return useQuery({
    queryKey: [acc, "all-bindings", projects.map((p) => p.name).join(",")],
    enabled: projects.length > 0,
    queryFn: async () => {
      const out: Record<string, Binding[]> = {};
      await Promise.all(
        projects.slice(0, 40).map(async (p) => {
          out[p.name] = await cf<ScriptSettings>(`/accounts/${acc}/workers/scripts/${p.name}/settings`).then((s) => s.bindings ?? []).catch(() => []);
        }),
      );
      return out;
    },
  });
}

export function StoragePage() {
  const { project } = useParams();
  const acc = useAccountId();
  const qc = useQueryClient();
  const storesQ = useStores();
  const projectsQ = useProjects();
  const bindingsQ = useAllBindings();
  const bindingsLoading = projectsQ.isLoading || bindingsQ.isLoading;
  const [connect, setConnect] = useState<Store | null>(null);
  const [consoleFor, setConsoleFor] = useState<Store | null>(null);
  const actions = useActions();
  const confirm = useConfirm();
  const usedBy = (s: Store) =>
    Object.entries(bindingsQ.data ?? {}).flatMap(([proj, bs]) => bs.filter((b) => storeOfBinding(b, [s])).map((b) => ({ project: proj, binding: b.name })));
  // Scoped to a project, the list depends on bindings too: keep the skeleton until both are in.
  const stores = project && bindingsLoading ? undefined : storesQ.data?.filter((s) => !project || usedBy(s).some((u) => u.project === project));
  const create = (type?: StoreType) => actions.open("createStore", { type });

  return (
    <Page>
      <PageTitle
        title="Storage"
        docs="https://developers.cloudflare.com/workers/platform/storage-options/"
        description={project ? `Databases and stores bound to ${project}.` : "D1 databases, R2 buckets and KV namespaces in this account."}
        actions={
          <>
            <Button icon={ArrowClockwiseIcon} aria-label="Refresh" shape="square" disabled={storesQ.isFetching} onClick={() => { storesQ.refetch(); bindingsQ.refetch(); }} />
            <Button variant="primary" icon={PlusIcon} onClick={() => create()}>Create database</Button>
          </>
        }
      />
      {storesQ.error ? (
        <ErrorState error={storesQ.error} onRetry={() => storesQ.refetch()} />
      ) : (
        <Skeleton id={project ? "storage:list:project" : "storage:list"} data={stores} sample={SAMPLE_STORES}>
          {(stores) => (
            <LayerCard className="overflow-hidden">
              <LayerCard.Secondary className="hidden md:grid grid-cols-[minmax(0,1.4fr)_100px_minmax(0,1fr)_minmax(0,1fr)_36px] items-center gap-3 text-xs font-medium text-kumo-subtle">
                <span>Name</span><span>Type</span><span>Details</span><span>Bound to</span><span />
              </LayerCard.Secondary>
              <LayerCard.Primary className="p-0">
                {stores.length === 0 && (
                  <div className="px-6 py-12 text-center text-[13px] text-kumo-subtle">{project ? `Nothing is bound to ${project} yet.` : "No databases or stores yet. Create one below."}</div>
                )}
                {stores.map((s) => {
                  const used = usedBy(s);
                  const Icon = meta[s.type].icon;
                  const detail = [s.size != null ? bytes(s.size) : null, s.detail, s.region].filter(Boolean).join(" · ") || "—";
                  return (
                    <div key={`${s.type}:${s.id}`} className="grid grid-cols-[minmax(0,1fr)_36px] items-center gap-x-3 gap-y-2 border-b border-kumo-hairline py-3.5 pr-2 pl-4 text-[13px] last:border-b-0 hover:bg-kumo-tint md:grid-cols-[minmax(0,1.4fr)_100px_minmax(0,1fr)_minmax(0,1fr)_36px] md:gap-y-0 md:py-3 md:pr-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <IconTile icon={Icon} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2"><span className="truncate text-[14px] font-medium text-kumo-strong md:text-[13px]">{s.name}</span><span className="md:hidden"><Badge variant="outline">{s.type}</Badge></span></div>
                          <div className="text-xs text-kumo-subtle"><span>{meta[s.type].desc}</span><span className="md:hidden"> · {detail}</span></div>
                        </div>
                      </div>
                      <span className="hidden md:block"><Badge variant="outline">{s.type}</Badge></span>
                      <div className="hidden truncate text-kumo-default tabular-nums md:block">{detail}</div>
                      <Skeleton loading={bindingsLoading} className="col-start-1 row-start-2 min-w-0 pl-12 md:col-auto md:row-auto md:pl-0">
                        <div className="flex flex-wrap gap-1">
                          {bindingsLoading ? (
                            <BoundChip>{SAMPLE_PROJECTS[0].name}</BoundChip>
                          ) : used.length === 0 ? (
                            <span className="py-0.5 text-xs text-kumo-inactive">Not bound</span>
                          ) : (
                            used.map((u) => <BoundChip key={u.project + u.binding} title={`env.${u.binding}`}>{u.project}</BoundChip>)
                          )}
                        </div>
                      </Skeleton>
                      <DropdownMenu>
                        <DropdownMenu.Trigger render={<Button size="sm" variant="ghost" shape="square" icon={DotsThreeIcon} aria-label={`${s.name} actions`} className="col-start-2 row-span-2 row-start-1 md:col-auto md:row-auto" />} />
                        <DropdownMenu.Content>
                          <DropdownMenu.Item icon={LinkSimpleIcon} onClick={() => setConnect(s)}>Bind to projects</DropdownMenu.Item>
                          <DropdownMenu.Item icon={TerminalWindowIcon} onClick={() => setConsoleFor(s)}>{s.type === "D1" ? "Open console" : "Browse"}</DropdownMenu.Item>
                          <DropdownMenu.Separator />
                          <DropdownMenu.Item
                            variant="danger"
                            icon={TrashIcon}
                            onClick={() =>
                              confirm({
                                title: `Delete ${s.name}?`,
                                description: `This ${meta[s.type].desc.toLowerCase()} and all of its data are deleted for good.`,
                                danger: true,
                                confirmLabel: `Delete ${s.type}`,
                                typeToConfirm: s.name,
                                body: <ConsequenceList items={["Every row, object or key it holds", ...(used.length ? [<>Workers using it ({used.map((u) => u.project).join(", ")}) will fail until you remove the binding</>] : []), ...(s.type === "R2" ? ["The bucket must be empty, or Cloudflare refuses"] : [])]} />,
                                onConfirm: async () => {
                                  await deleteStore(acc, s);
                                  await qc.invalidateQueries({ queryKey: [acc, "stores"] });
                                },
                                success: { title: `${s.name} deleted` },
                              })
                            }
                          >
                            Delete
                          </DropdownMenu.Item>
                        </DropdownMenu.Content>
                      </DropdownMenu>
                    </div>
                  );
                })}
              </LayerCard.Primary>
            </LayerCard>
          )}
        </Skeleton>
      )}

      <h2 className="mt-8 mb-3 lg:mt-10 text-base font-medium text-kumo-strong">Create a new store</h2>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {catalog.map((c) => (
          <button key={c.title} onClick={() => create(c.title)} className="group flex flex-col gap-3 rounded-xl bg-kumo-base p-4 text-left ring-1 ring-kumo-hairline transition-[box-shadow,transform] duration-150 hover:shadow-md active:scale-[0.99] outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50">
            <div className="flex items-center justify-between">
              <IconTile icon={c.icon} />
              <CaretRightIcon size={12} className="text-kumo-inactive group-hover:text-kumo-default" />
            </div>
            <div>
              <div className="text-[13px] font-medium text-kumo-strong">{c.title}</div>
              <div className="mt-0.5 text-[13px] text-kumo-subtle">{c.desc}</div>
            </div>
          </button>
        ))}
      </div>
      {connect && <ConnectDialog store={connect} current={usedBy(connect)} onClose={() => setConnect(null)} />}
      {consoleFor && <ConsoleDialog store={consoleFor} onClose={() => setConsoleFor(null)} />}
    </Page>
  );
}

function BoundChip({ title, children }: { title?: string; children: string }) {
  return <span title={title} className="rounded-md px-1.5 py-0.5 text-xs text-kumo-subtle ring-1 ring-kumo-hairline">{children}</span>;
}

const defaultBinding = (s: Store) => s.name.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "") || s.type;

function ConnectDialog({ store, current, onClose }: { store: Store; current: { project: string; binding: string }[]; onClose: () => void }) {
  const acc = useAccountId();
  const qc = useQueryClient();
  const toast = useKumoToastManager();
  const projectsQ = useProjects();
  const [open, setOpen] = useState(true);
  const before = current.map((c) => c.project);
  const [picked, setPicked] = useState<string[]>(before);
  const [binding, setBinding] = useState(current[0]?.binding ?? defaultBinding(store));
  const close = (o: boolean) => { setOpen(o); if (!o) setTimeout(onClose, 200); };
  const added = picked.filter((p) => !before.includes(p));
  const removed = before.filter((p) => !picked.includes(p));
  return (
    <FormDialog
      open={open}
      onOpenChange={close}
      icon={LinkSimpleIcon}
      title={`Bind ${store.name}`}
      description={<>Available in code as <span className="font-mono text-kumo-default">env.{binding || "…"}</span>. Applies right away, without a new deployment.</>}
      submitLabel="Save bindings"
      canSubmit={!!binding && (added.length > 0 || removed.length > 0)}
      onSubmit={async () => {
        for (const p of [...added, ...removed]) {
          const settings = await cf<ScriptSettings>(`/accounts/${acc}/workers/scripts/${p}/settings`);
          const old = current.find((c) => c.project === p)?.binding;
          const next = added.includes(p) ? mergeBindings(settings.bindings, { upsert: bindingFor(store, binding) }) : mergeBindings(settings.bindings, { remove: old });
          await patchSettings(acc, p, { bindings: next });
        }
        await qc.invalidateQueries({ queryKey: [acc] });
        toast.add({ title: "Bindings updated", description: [added.length && `Bound to ${added.join(", ")}`, removed.length && `Removed from ${removed.join(", ")}`].filter(Boolean).join(" · "), variant: "success" });
      }}
    >
      <div className="flex flex-col gap-4">
        <Input label="Binding name" value={binding} onChange={(e) => setBinding(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_"))} className="font-mono" />
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-kumo-default">Projects</legend>
          <Skeleton id="storage:bind-projects" data={projectsQ.data} sample={SAMPLE_PROJECTS} error={projectsQ.error && <p className="text-[13px] text-kumo-danger">{(projectsQ.error as Error).message}</p>}>
            {(projects) => (
              <div className="max-h-72 divide-y divide-kumo-hairline overflow-y-auto rounded-lg ring-1 ring-kumo-hairline">
                {projects.map((p) => {
                  const on = picked.includes(p.name);
                  return (
                    <label key={p.name} className={cn("flex min-h-11 cursor-pointer items-center gap-3 px-3 text-[13px] transition-colors hover:bg-kumo-tint", on && "bg-kumo-tint/60")}>
                      <Checkbox checked={on} onCheckedChange={(v) => setPicked((l) => (v ? [...l, p.name] : l.filter((x) => x !== p.name)))} aria-label={p.name} />
                      <span className="flex-1 text-kumo-default">{p.name}</span>
                      {before.includes(p.name) && !on && <span className="text-xs text-kumo-danger">Will unbind</span>}
                      {!before.includes(p.name) && on && <span className="text-xs text-kumo-success">New</span>}
                    </label>
                  );
                })}
                {projects.length === 0 && <div className="px-3 py-4 text-[13px] text-kumo-subtle">No Workers in this account yet.</div>}
              </div>
            )}
          </Skeleton>
        </fieldset>
      </div>
    </FormDialog>
  );
}

type Result = { cols: string[]; rows: string[][]; info: string };
const SAMPLE_RESULT: Result = { cols: ["name", "type"], rows: [["sample_table", "table"], ["sample_table", "table"], ["sample_view", "view"]], info: "3 rows · 3 read · 0 changed · 0.20 ms · 120 ms round trip" };

function ConsoleDialog({ store, onClose }: { store: Store; onClose: () => void }) {
  const acc = useAccountId();
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState(store.type === "D1" ? "SELECT name, type FROM sqlite_master WHERE type IN ('table','view') ORDER BY name;" : "");
  const [state, setState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const close = (o: boolean) => { setOpen(o); if (!o) setTimeout(onClose, 200); };
  const cell = (v: unknown) => (v == null ? "NULL" : typeof v === "object" ? JSON.stringify(v) : String(v));

  const run = async () => {
    setState("running");
    const t = performance.now();
    try {
      let r: Result;
      if (store.type === "D1") {
        const res = await cf<{ results: Record<string, unknown>[]; meta?: { duration?: number; rows_read?: number; changes?: number } }[]>(`/accounts/${acc}/d1/database/${store.id}/query`, { method: "POST", body: { sql: query } });
        const last = res[res.length - 1] ?? { results: [] };
        const cols = Object.keys(last.results[0] ?? {});
        r = { cols, rows: last.results.map((row) => cols.map((c) => cell(row[c]))), info: `${last.results.length} rows · ${last.meta?.rows_read ?? 0} read · ${last.meta?.changes ?? 0} changed · ${(last.meta?.duration ?? 0).toFixed(2)} ms` };
      } else if (store.type === "R2") {
        const res = await cf<{ key: string; size: number; last_modified: string }[] | { objects: { key: string; size: number; last_modified: string }[] }>(`/accounts/${acc}/r2/buckets/${store.name}/objects`, { query: { prefix: query, per_page: 100 } });
        const objs = Array.isArray(res) ? res : res.objects ?? [];
        r = { cols: ["key", "size", "last modified"], rows: objs.map((o) => [o.key, bytes(o.size), new Date(o.last_modified).toLocaleString()]), info: `${objs.length} objects` };
      } else {
        const res = await cf<{ name: string; expiration?: number; metadata?: unknown }[]>(`/accounts/${acc}/storage/kv/namespaces/${store.id}/keys`, { query: { prefix: query, limit: 100 } });
        r = { cols: ["key", "expires", "metadata"], rows: res.map((k) => [k.name, k.expiration ? new Date(k.expiration * 1000).toLocaleString() : "never", k.metadata ? JSON.stringify(k.metadata) : ""]), info: `${res.length} keys` };
      }
      setResult({ ...r, info: `${r.info} · ${Math.round(performance.now() - t)} ms round trip` });
      setState("done");
    } catch (e) {
      setError((e as Error).message);
      setState("error");
    }
  };
  return (
    <Modal
      open={open}
      onOpenChange={close}
      size="xl"
      icon={TerminalWindowIcon}
      title={<span className="flex items-center gap-2">{store.name} <Badge variant="outline">{store.type}</Badge></span>}
      description={store.type === "D1" ? "Runs SQL on the database. Writes are applied for real." : store.type === "R2" ? "List objects by prefix (leave empty for all)." : "List keys by prefix (leave empty for all)."}
      footer={<Button onClick={() => close(false)}>Close</Button>}
    >
      <form onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); run(); }} className="flex flex-col gap-3">
        <div className="flex items-start gap-2 rounded-lg bg-kumo-recessed p-2 ring-1 ring-kumo-hairline focus-within:ring-2 focus-within:ring-kumo-focus/50">
          <textarea
            aria-label={store.type === "D1" ? "SQL query" : "Prefix"}
            placeholder={store.type === "D1" ? "SELECT * FROM users LIMIT 10;" : "images/"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey || store.type !== "D1")) { e.preventDefault(); run(); } }}
            rows={store.type === "D1" ? 3 : 1}
            spellCheck={false}
            className="min-w-0 flex-1 resize-none bg-transparent px-1.5 py-1 font-mono text-xs leading-5 text-kumo-strong outline-none"
          />
          <Button type="submit" size="sm" variant="primary" disabled={state === "running" || (store.type === "D1" && !query.trim())} className="shrink-0">
            <BusyLabel busy={state === "running"}><PlayIcon />{store.type === "D1" ? "Run" : "List"}</BusyLabel>
          </Button>
        </div>
        <p className="-mt-1 hidden text-xs text-kumo-subtle sm:block">{store.type === "D1" ? "Ctrl + Enter to run" : "Enter to list"}</p>
      </form>
      <div className="mt-3 min-h-40">
        {state === "idle" && <div className="flex h-40 items-center justify-center rounded-lg text-[13px] text-kumo-subtle ring-1 ring-kumo-hairline ring-dashed">Results show up here</div>}
        {state === "error" && <div className="rounded-lg bg-kumo-danger/5 p-3 font-mono text-xs break-words text-kumo-danger ring-1 ring-kumo-danger/25">{error}</div>}
        {(state === "running" || state === "done") && (
          // A re-run is drawn from the result on screen; the first from a sample about as tall as the placeholder.
          <Skeleton id={`storage:console:${store.type}`} loading={state === "running"} data={result} sample={SAMPLE_RESULT}>
            {(result) => (
              <>
                {result.rows.length === 0 ? (
                  <div className="flex h-24 items-center justify-center rounded-lg text-[13px] text-kumo-subtle ring-1 ring-kumo-hairline">No results</div>
                ) : (
                  <div className="max-h-[420px] overflow-auto rounded-lg ring-1 ring-kumo-hairline">
                    <table className="w-full text-left font-mono text-xs">
                      <thead className="sticky top-0 bg-kumo-elevated text-kumo-subtle"><tr>{result.cols.map((c) => <th key={c} className="border-b border-kumo-hairline px-3 py-2 font-medium">{c}</th>)}</tr></thead>
                      <tbody>{result.rows.map((r, i) => <tr key={i} className="border-b border-kumo-hairline last:border-0 hover:bg-kumo-tint">{r.map((v, j) => <td key={j} className="max-w-[320px] truncate px-3 py-2 whitespace-nowrap text-kumo-default">{v}</td>)}</tr>)}</tbody>
                    </table>
                  </div>
                )}
                <p className="mt-2 text-xs text-kumo-subtle tabular-nums">{result.info}</p>
              </>
            )}
          </Skeleton>
        )}
      </div>
    </Modal>
  );
}
