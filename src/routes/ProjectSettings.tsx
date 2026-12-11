import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, DropdownMenu, Input, Loader, Select, SensitiveInput, Switch, Textarea, useKumoToastManager } from "@cloudflare/kumo";
import { Skeleton } from "skullet/react";
import { ArrowSquareOutIcon, BracketsCurlyIcon, ClockIcon, CopyIcon, DotsThreeIcon, EyeSlashIcon, GithubLogoIcon, LinkSimpleIcon, PencilSimpleIcon, PlusIcon, TrashIcon, TreeStructureIcon } from "@phosphor-icons/react";
import { cf } from "../lib/cf";
import { bindingFor, mergeBindings, patchSettings, storeOfBinding, useProject, useScriptSettings, useStores, type Binding, type ScriptSettings } from "../lib/data";
import { SAMPLE_PROJECT, SAMPLE_SETTINGS } from "../lib/samples";
import { BusyLabel, ErrorState, JumpChips, OnThisPage, Page, Section, SettingRow } from "../components/ui";
import { ConsequenceList, CopyField, FormDialog, useConfirm } from "../components/dialogs";

const nav = [
  { id: "variables", label: "Variables and secrets" },
  { id: "bindings", label: "Bindings" },
  { id: "domains", label: "Domains and routes" },
  { id: "triggers", label: "Cron triggers" },
  { id: "runtime", label: "Runtime" },
  { id: "build", label: "Build" },
  { id: "general", label: "General" },
  { id: "danger", label: "Danger zone", danger: true },
];

const VAR_TYPES = ["plain_text", "secret_text", "json"];
const settingsPath = (acc: string, p: string) => `/accounts/${acc}/workers/scripts/${p}/settings`;

// Sample with variables too, so the skeleton has rows in both sections.
const SAMPLE: ScriptSettings = {
  ...SAMPLE_SETTINGS,
  bindings: [{ name: "SAMPLE_URL", type: "plain_text", text: "https://api.example.com" }, { name: "SAMPLE_KEY", type: "secret_text" }, ...SAMPLE_SETTINGS.bindings],
};
const SAMPLE_CRONS = [{ cron: "*/30 * * * *" }];

export function ProjectSettings() {
  const { team = "", project = "" } = useParams();
  const p = useProject(project).project;
  const settings = useScriptSettings(project);
  const confirm = useConfirm();
  const navigate = useNavigate();
  const qc = useQueryClient();

  return (
    <Page>
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_200px]">
        <div className="flex min-w-0 flex-col gap-8 lg:gap-10">
          <JumpChips items={nav} />
          {settings.error ? (
            <ErrorState error={settings.error} onRetry={() => settings.refetch()} />
          ) : (
            <Skeleton id="project:settings:bindings" data={settings.data} sample={SAMPLE}>
              {(s) => (
                <div className="flex flex-col gap-8 lg:gap-10">
                  <EnvVarsSection account={team} project={project} bindings={s.bindings ?? []} />
                  <BindingsSection account={team} project={project} bindings={s.bindings ?? []} />
                </div>
              )}
            </Skeleton>
          )}
          <DomainsSection account={team} project={project} />
          <TriggersSection account={team} project={project} />
          {!settings.error && (
            <Skeleton id="project:settings:runtime" data={settings.data} sample={SAMPLE}>
              {(s) => <RuntimeSection account={team} project={project} s={s} />}
            </Skeleton>
          )}

          <Section id="build" title="Build">
            <SettingRow
              label={<span className="flex items-center gap-2"><GithubLogoIcon /> Git builds</span>}
              description="Workers Builds deploys this Worker on every push. Connect or change the repository in Cloudflare."
            >
              <a href={`https://dash.cloudflare.com/${team}/workers/services/view/${project}/production/settings#builds`} target="_blank" rel="noreferrer">
                <Button size="sm" icon={ArrowSquareOutIcon}>Build settings</Button>
              </a>
            </SettingRow>
          </Section>

          <Section id="general" title="General">
            <Skeleton id="project:settings:general" data={p} sample={SAMPLE_PROJECT}>
              {(p) => (
                <>
                  <SettingRow label="Project name" description="Worker names can't be changed. Create a new project to use another name."><span className="font-mono text-[13px] text-kumo-default">{p.name}</span></SettingRow>
                  <SettingRow label="Script tag"><CopyField value={p.id} className="w-64" /></SettingRow>
                  <SettingRow label="Created"><span className="text-[13px] text-kumo-default">{new Date(p.created).toLocaleString()}</span></SettingRow>
                </>
              )}
            </Skeleton>
          </Section>

          <Section id="danger" title="Danger zone" danger>
            <SettingRow label="Delete project" description="Permanently delete this Worker, its versions, routes and variables.">
              <Button
                size="sm"
                variant="destructive"
                onClick={() =>
                  confirm({
                    title: `Delete ${project}?`,
                    description: "This can't be undone.",
                    danger: true,
                    confirmLabel: "Delete project",
                    typeToConfirm: project,
                    body: <ConsequenceList items={["All versions and deployments", "Custom domains and routes stop serving", "Variables, secrets and bindings (bound databases are kept)"]} />,
                    onConfirm: async () => {
                      await cf(`/accounts/${team}/workers/scripts/${project}`, { method: "DELETE", query: { force: true } });
                      await qc.invalidateQueries({ queryKey: [team] });
                      navigate(`/${team}`);
                    },
                    success: { title: "Project deleted", description: project },
                  })
                }
              >
                Delete project
              </Button>
            </SettingRow>
          </Section>
        </div>
        <OnThisPage items={nav} />
      </div>
    </Page>
  );
}

/* ───────────── Variables & secrets ───────────── */

function EnvVarsSection({ account, project, bindings }: { account: string; project: string; bindings: Binding[] }) {
  const confirm = useConfirm();
  const toast = useKumoToastManager();
  const qc = useQueryClient();
  const vars = bindings.filter((b) => VAR_TYPES.includes(b.type));
  const [dialog, setDialog] = useState<{ initial?: Binding } | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: [account, "settings", project] });
  const secretPath = (n: string) => `/accounts/${account}/workers/scripts/${project}/secrets/${encodeURIComponent(n)}`;
  const fresh = () => cf<{ bindings: Binding[] }>(settingsPath(account, project)).then((s) => s.bindings ?? []);

  const remove = (v: Binding) =>
    confirm({
      title: `Delete ${v.name}?`,
      description: "Your Worker stops seeing it immediately.",
      danger: true,
      confirmLabel: "Delete variable",
      onConfirm: async () => {
        if (v.type === "secret_text") await cf(secretPath(v.name), { method: "DELETE" });
        else await patchSettings(account, project, { bindings: mergeBindings(await fresh(), { remove: v.name }) });
        await refresh();
      },
      success: { title: "Variable deleted", description: v.name },
    });

  return (
    <Section id="variables" title="Variables and secrets" description="Exposed on env. Secrets are encrypted and can't be read back." action={<Button size="sm" icon={PlusIcon} onClick={() => setDialog({})}>Add variable</Button>}>
      {vars.length === 0 && <div className="px-5 py-6 text-[13px] text-kumo-subtle">No variables yet.</div>}
      {vars.map((v) => (
        <div key={v.name} className="flex items-center gap-3 border-b border-kumo-hairline px-4 py-3 text-[13px] last:border-b-0 sm:px-5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-kumo-recessed text-kumo-subtle ring-1 ring-kumo-hairline">
            {v.type === "secret_text" ? <EyeSlashIcon size={14} /> : <BracketsCurlyIcon size={14} />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate font-mono text-kumo-strong">{v.name}</div>
            <div className="truncate font-mono text-xs text-kumo-subtle">
              {v.type === "secret_text" ? "Encrypted" : v.type === "json" ? JSON.stringify(v.json) : String(v.text ?? "")}
            </div>
          </div>
          <Badge variant="outline">{v.type === "secret_text" ? "Secret" : v.type === "json" ? "JSON" : "Text"}</Badge>
          <DropdownMenu>
            <DropdownMenu.Trigger render={<Button size="sm" variant="ghost" shape="square" icon={DotsThreeIcon} aria-label={`${v.name} actions`} />} />
            <DropdownMenu.Content>
              <DropdownMenu.Item icon={PencilSimpleIcon} onClick={() => setDialog({ initial: v })}>Edit</DropdownMenu.Item>
              <DropdownMenu.Item icon={CopyIcon} onClick={() => { navigator.clipboard?.writeText(v.name); toast.add({ title: "Name copied", description: v.name, variant: "info" }); }}>Copy name</DropdownMenu.Item>
              <DropdownMenu.Separator />
              <DropdownMenu.Item variant="danger" icon={TrashIcon} onClick={() => remove(v)}>Delete</DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu>
        </div>
      ))}
      {dialog && (
        <EnvVarDialog
          initial={dialog.initial}
          taken={bindings.map((b) => b.name).filter((n) => n !== dialog.initial?.name)}
          onClose={() => setDialog(null)}
          onSave={async (name, type, value) => {
            const old = dialog.initial;
            const keepSecret = old?.type === "secret_text" && type === "secret_text" && old.name === name && !value;
            if (!keepSecret) {
              // Drop the previous entry when its name or kind changes.
              if (old && old.type === "secret_text" && (old.name !== name || type !== "secret_text")) await cf(secretPath(old.name), { method: "DELETE" });
              if (type === "secret_text") {
                await cf(`/accounts/${account}/workers/scripts/${project}/secrets`, { method: "PUT", body: { name, text: value, type: "secret_text" } });
                if (old && old.type !== "secret_text") await patchSettings(account, project, { bindings: mergeBindings(await fresh(), { remove: old.name }) });
              } else {
                let base = await fresh();
                if (old && old.name !== name && old.type !== "secret_text") base = mergeBindings(base, { remove: old.name });
                const upsert = (type === "json" ? { name, type: "json", json: JSON.parse(value) } : { name, type: "plain_text", text: value }) as Binding;
                await patchSettings(account, project, { bindings: mergeBindings(base, { upsert }) });
              }
            }
            await refresh();
            toast.add({ title: old ? "Variable updated" : "Variable added", description: name, variant: "success" });
          }}
        />
      )}
    </Section>
  );
}

function EnvVarDialog({ initial, taken, onClose, onSave }: { initial?: Binding; taken: string[]; onClose: () => void; onSave: (name: string, type: string, value: string) => Promise<void> }) {
  const [open, setOpen] = useState(true);
  const [name, setName] = useState(initial?.name ?? "");
  const [type, setType] = useState<string>(initial?.type ?? "plain_text");
  const [value, setValue] = useState(initial?.type === "json" ? JSON.stringify(initial.json, null, 2) : initial?.type === "plain_text" ? String(initial.text ?? "") : "");
  const close = (o: boolean) => { setOpen(o); if (!o) setTimeout(onClose, 200); };
  let jsonError = "";
  if (type === "json") try { JSON.parse(value || "null"); } catch (e) { jsonError = (e as Error).message; }
  const dup = taken.includes(name);
  const sameSecret = initial?.type === "secret_text" && type === "secret_text" && name === initial.name;
  const valueOk = type !== "secret_text" || value.length > 0 || false;
  return (
    <FormDialog
      open={open}
      onOpenChange={close}
      icon={BracketsCurlyIcon}
      title={initial ? `Edit ${initial.name}` : "Add variable"}
      submitLabel={initial ? "Save" : "Add variable"}
      canSubmit={/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !dup && !jsonError && valueOk && !(sameSecret && !value)}
      onSubmit={() => onSave(name, type, value)}
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_150px]">
          <div>
            <Input autoFocus label="Name" placeholder="API_URL" value={name} onChange={(e) => setName(e.target.value.replace(/[^A-Za-z0-9_]/g, "_"))} className="font-mono" />
            {dup && <p className="mt-1.5 text-xs text-kumo-danger">A binding with this name already exists.</p>}
          </div>
          <Select className="w-full" label="Type" hideLabel={false} value={type} onValueChange={(v) => setType(String(v))} items={{ plain_text: "Text", secret_text: "Secret", json: "JSON" }} />
        </div>
        {type === "secret_text" ? (
          <div>
            <SensitiveInput label="Value" placeholder={initial?.type === "secret_text" ? "Enter a new value" : "Value"} value={value} onValueChange={setValue} />
            <p className="mt-1.5 text-xs text-kumo-subtle">Secrets are write-only.{initial?.type === "secret_text" ? " Enter the new value to replace it." : ""}</p>
          </div>
        ) : (
          <div>
            <Textarea label="Value" rows={type === "json" ? 6 : 3} value={value} onValueChange={setValue} className="font-mono" />
            {jsonError && <p className="mt-1.5 font-mono text-xs text-kumo-danger">{jsonError}</p>}
          </div>
        )}
      </div>
    </FormDialog>
  );
}

/* ───────────── Bindings ───────────── */

function BindingsSection({ account, project, bindings }: { account: string; project: string; bindings: Binding[] }) {
  const confirm = useConfirm();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useKumoToastManager();
  const stores = useStores().data ?? [];
  const list = bindings.filter((b) => !VAR_TYPES.includes(b.type));
  const [adding, setAdding] = useState(false);
  const [pick, setPick] = useState("");
  const [name, setName] = useState("");
  const picked = stores.find((s) => `${s.type}:${s.id}` === pick);
  useEffect(() => { if (picked && !name) setName(picked.name.toUpperCase().replace(/[^A-Z0-9]+/g, "_")); }, [picked, name]);
  const fresh = () => cf<{ bindings: Binding[] }>(settingsPath(account, project)).then((s) => s.bindings ?? []);

  return (
    <Section id="bindings" title="Bindings" description="Resources your code reaches on env." action={<Button size="sm" icon={PlusIcon} onClick={() => { setPick(""); setName(""); setAdding(true); }}>Add binding</Button>}>
      {list.length === 0 && <div className="px-5 py-6 text-[13px] text-kumo-subtle">No bindings yet.</div>}
      {list.map((b) => {
        const store = storeOfBinding(b, stores);
        const raw = b as Record<string, unknown>;
        const target = String(store?.name ?? raw.bucket_name ?? raw.namespace_id ?? raw.id ?? raw.service ?? raw.class_name ?? raw.dataset ?? "");
        return (
          <div key={b.name} className="flex items-center gap-3 border-b border-kumo-hairline px-4 py-3 text-[13px] last:border-b-0 sm:px-5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-kumo-recessed text-kumo-subtle ring-1 ring-kumo-hairline"><TreeStructureIcon size={14} /></span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-mono text-kumo-strong">{b.name}</div>
              <div className="truncate text-xs text-kumo-subtle">{b.type.replace(/_/g, " ")}{target ? ` · ${target}` : ""}</div>
            </div>
            <DropdownMenu>
              <DropdownMenu.Trigger render={<Button size="sm" variant="ghost" shape="square" icon={DotsThreeIcon} aria-label={`${b.name} actions`} />} />
              <DropdownMenu.Content>
                {store && <DropdownMenu.Item icon={LinkSimpleIcon} onClick={() => navigate(`/${account}/storage`)}>Open in Storage</DropdownMenu.Item>}
                <DropdownMenu.Item icon={CopyIcon} onClick={() => { navigator.clipboard?.writeText(`env.${b.name}`); toast.add({ title: "Copied", description: `env.${b.name}`, variant: "info" }); }}>Copy env.{b.name}</DropdownMenu.Item>
                <DropdownMenu.Separator />
                <DropdownMenu.Item
                  variant="danger"
                  icon={TrashIcon}
                  onClick={() =>
                    confirm({
                      title: `Remove ${b.name}?`,
                      description: "The resource itself is kept. Code using this binding will fail.",
                      danger: true,
                      confirmLabel: "Remove binding",
                      onConfirm: async () => {
                        await patchSettings(account, project, { bindings: mergeBindings(await fresh(), { remove: b.name }) });
                        await qc.invalidateQueries({ queryKey: [account] });
                      },
                      success: { title: "Binding removed", description: b.name },
                    })
                  }
                >
                  Remove
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu>
          </div>
        );
      })}
      <FormDialog
        open={adding}
        onOpenChange={setAdding}
        icon={TreeStructureIcon}
        title="Add binding"
        description="Bind a D1 database, R2 bucket or KV namespace from this account."
        submitLabel="Add binding"
        canSubmit={!!picked && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !bindings.some((b) => b.name === name)}
        onSubmit={async () => {
          await patchSettings(account, project, { bindings: mergeBindings(await fresh(), { upsert: bindingFor(picked!, name) }) });
          await qc.invalidateQueries({ queryKey: [account] });
          toast.add({ title: "Binding added", description: `env.${name} → ${picked!.name}`, variant: "success" });
        }}
      >
        <div className="flex flex-col gap-4">
          {stores.length === 0 ? (
            <p className="text-[13px] text-kumo-subtle">No D1, R2 or KV in this account yet. Create one in Storage first.</p>
          ) : (
            <Select
              className="w-full"
              label="Resource"
              hideLabel={false}
              value={pick}
              onValueChange={(v) => { setPick(String(v)); setName(""); }}
              items={Object.fromEntries([["", "Pick a resource"], ...stores.map((s) => [`${s.type}:${s.id}`, `${s.type} · ${s.name}`])])}
            />
          )}
          <Input label="Binding name" value={name} onChange={(e) => setName(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_"))} className="font-mono" />
        </div>
      </FormDialog>
    </Section>
  );
}

/* ───────────── workers.dev & routes ───────────── */

function DomainsSection({ account, project }: { account: string; project: string }) {
  const qc = useQueryClient();
  const toast = useKumoToastManager();
  const sub = useQuery({
    queryKey: [account, "script-subdomain", project],
    queryFn: () => cf<{ enabled: boolean; previews_enabled: boolean }>(`/accounts/${account}/workers/scripts/${project}/subdomain`),
  });
  const routes = useQuery({
    queryKey: [account, "routes", project],
    queryFn: async () => {
      const zones = await cf<{ id: string; name: string }[]>(`/zones`, { query: { "account.id": account, per_page: 50 } });
      const all = await Promise.all(zones.map((z) => cf<{ id: string; pattern: string; script?: string }[]>(`/zones/${z.id}/workers/routes`).catch(() => [])));
      return all.flat().filter((r) => r.script === project);
    },
  });
  const set = async (patch: Partial<{ enabled: boolean; previews_enabled: boolean }>) => {
    const next = { enabled: sub.data?.enabled ?? false, previews_enabled: sub.data?.previews_enabled ?? false, ...patch };
    await cf(`/accounts/${account}/workers/scripts/${project}/subdomain`, { method: "POST", body: next });
    await qc.invalidateQueries({ queryKey: [account, "script-subdomain", project] });
    toast.add({ title: "Saved", description: `workers.dev ${next.enabled ? "on" : "off"} · previews ${next.previews_enabled ? "on" : "off"}`, variant: "success" });
  };
  return (
    <Section id="domains" title="Domains and routes" description="Custom domains are managed on the Domains tab.">
      <SettingRow label="workers.dev" description="Serve the Worker on its workers.dev URL.">
        <Skeleton loading={sub.isLoading}><AsyncSwitch label="workers.dev" checked={!!sub.data?.enabled} onChange={(v) => set({ enabled: v })} /></Skeleton>
      </SettingRow>
      <SettingRow label="Preview URLs" description="Give every version its own URL.">
        <Skeleton loading={sub.isLoading}><AsyncSwitch label="Preview URLs" checked={!!sub.data?.previews_enabled} onChange={(v) => set({ previews_enabled: v })} /></Skeleton>
      </SettingRow>
      <SettingRow label="Routes" description={<Skeleton loading={routes.isLoading}>{routes.data?.length ? "Zone routes pointing at this Worker." : "No zone route points at this Worker."}</Skeleton>}>
        {routes.data && routes.data.length > 0 && (
          <div className="flex flex-col items-end gap-1">
            {routes.data.map((r) => <span key={r.id} className="font-mono text-xs text-kumo-default">{r.pattern}</span>)}
          </div>
        )}
      </SettingRow>
    </Section>
  );
}

/* ───────────── Cron triggers ───────────── */

function TriggersSection({ account, project }: { account: string; project: string }) {
  const qc = useQueryClient();
  const toast = useKumoToastManager();
  const confirm = useConfirm();
  const q = useQuery({
    queryKey: [account, "schedules", project],
    queryFn: () => cf<{ schedules: { cron: string }[] }>(`/accounts/${account}/workers/scripts/${project}/schedules`).then((r) => r.schedules ?? []),
  });
  const [adding, setAdding] = useState(false);
  const [cron, setCron] = useState("*/30 * * * *");
  const save = async (list: string[]) => {
    await cf(`/accounts/${account}/workers/scripts/${project}/schedules`, { method: "PUT", body: list.map((c) => ({ cron: c })) });
    await qc.invalidateQueries({ queryKey: [account, "schedules", project] });
  };
  const crons = (q.data ?? []).map((s) => s.cron);
  return (
    <Section id="triggers" title="Cron triggers" description="Run the scheduled() handler on a schedule (UTC)." action={<Button size="sm" icon={PlusIcon} onClick={() => setAdding(true)}>Add cron</Button>}>
      {q.error ? (
        <div className="px-5 py-6 text-[13px] text-kumo-danger">{(q.error as Error).message}</div>
      ) : (
        <Skeleton id="project:settings:triggers" data={q.data} sample={SAMPLE_CRONS}>
          {(list) =>
            list.length === 0 ? (
              <div className="px-5 py-6 text-[13px] text-kumo-subtle">No cron triggers.</div>
            ) : (
              list.map(({ cron: c }) => (
                <div key={c} className="flex items-center gap-3 border-b border-kumo-hairline px-4 py-3 text-[13px] last:border-b-0 sm:px-5">
                  <ClockIcon className="text-kumo-subtle" />
                  <span className="flex-1 font-mono text-kumo-strong">{c}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    shape="square"
                    icon={TrashIcon}
                    aria-label={`Delete ${c}`}
                    onClick={() => confirm({ title: `Delete ${c}?`, description: "The scheduled handler stops running on this schedule.", danger: true, confirmLabel: "Delete cron", onConfirm: () => save(crons.filter((x) => x !== c)), success: { title: "Cron deleted", description: c } })}
                  />
                </div>
              ))
            )
          }
        </Skeleton>
      )}
      <FormDialog
        open={adding}
        onOpenChange={setAdding}
        icon={ClockIcon}
        title="Add cron trigger"
        description="Standard cron syntax, 5 fields, in UTC."
        submitLabel="Add cron"
        canSubmit={cron.trim().split(/\s+/).length === 5 && !crons.includes(cron.trim())}
        onSubmit={async () => {
          await save([...crons, cron.trim()]);
          toast.add({ title: "Cron added", description: cron, variant: "success" });
        }}
      >
        <Input autoFocus label="Schedule" value={cron} onChange={(e) => setCron(e.target.value)} className="font-mono" />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[["Every 5 min", "*/5 * * * *"], ["Hourly", "0 * * * *"], ["Daily 00:00", "0 0 * * *"], ["Mondays 9:00", "0 9 * * 1"]].map(([l, v]) => (
            <button key={v} type="button" onClick={() => setCron(v)} className="rounded-md px-2 py-1 text-xs text-kumo-subtle ring-1 ring-kumo-hairline hover:bg-kumo-tint hover:text-kumo-default">{l}</button>
          ))}
        </div>
      </FormDialog>
    </Section>
  );
}

/* ───────────── Runtime ───────────── */

function RuntimeSection({ account, project, s }: { account: string; project: string; s: ScriptSettings }) {
  const qc = useQueryClient();
  const toast = useKumoToastManager();
  const [date, setDate] = useState(s.compatibility_date ?? "");
  const [flags, setFlags] = useState((s.compatibility_flags ?? []).join(", "));
  const [saving, setSaving] = useState(false);
  const dirty = date !== (s.compatibility_date ?? "") || flags !== (s.compatibility_flags ?? []).join(", ");
  const patch = async (body: Parameters<typeof patchSettings>[2], msg: string) => {
    await patchSettings(account, project, body);
    await qc.invalidateQueries({ queryKey: [account, "settings", project] });
    toast.add({ title: "Saved", description: msg, variant: "success" });
  };
  return (
    <Section
      id="runtime"
      title="Runtime"
      action={
        <Button
          size="sm"
          disabled={!dirty || saving}
          onClick={async () => {
            setSaving(true);
            try {
              await patch({ compatibility_date: date, compatibility_flags: flags.split(/[\s,]+/).filter(Boolean) }, "Compatibility settings");
            } catch (e) {
              toast.add({ title: "Couldn't save", description: (e as Error).message, variant: "error" });
            }
            setSaving(false);
          }}
        >
          <BusyLabel busy={saving}>Save</BusyLabel>
        </Button>
      }
    >
      <SettingRow label="Compatibility date" description="Pins the Workers runtime behaviour."><Input size="sm" aria-label="Compatibility date" value={date} onChange={(e) => setDate(e.target.value)} className="w-36 font-mono" /></SettingRow>
      <SettingRow label="Compatibility flags" description="Comma separated, for example nodejs_compat."><Input size="sm" aria-label="Compatibility flags" value={flags} onChange={(e) => setFlags(e.target.value)} className="w-64 font-mono" /></SettingRow>
      <SettingRow label="Smart Placement" description="Run your code close to your backend instead of the user.">
        <AsyncSwitch label="Smart Placement" checked={s.placement?.mode === "smart"} onChange={(v) => patch({ placement: v ? { mode: "smart" } : {} }, `Smart Placement ${v ? "on" : "off"}`)} />
      </SettingRow>
      <SettingRow label="Observability" description="Collect logs and traces. Needed for the Logs tab.">
        <AsyncSwitch label="Observability" checked={!!s.observability?.enabled} onChange={(v) => patch({ observability: { ...(s.observability ?? {}), enabled: v } }, `Observability ${v ? "on" : "off"}`)} />
      </SettingRow>
      <SettingRow label="Logpush" description="Send trace events to your Logpush jobs.">
        <AsyncSwitch label="Logpush" checked={!!s.logpush} onChange={(v) => patch({ logpush: v }, `Logpush ${v ? "on" : "off"}`)} />
      </SettingRow>
    </Section>
  );
}

/** A switch that calls the API and rolls back if it fails. */
function AsyncSwitch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => Promise<void> }) {
  const toast = useKumoToastManager();
  const [value, setValue] = useState(checked);
  const [busy, setBusy] = useState(false);
  useEffect(() => setValue(checked), [checked]);
  return (
    <span className="relative flex items-center">
      {busy && <span className="absolute right-full mr-2 flex"><Loader size="sm" /></span>}
      <Switch
        aria-label={label}
        checked={value}
        disabled={busy}
        onCheckedChange={async (v: boolean) => {
          setValue(v);
          setBusy(true);
          try {
            await onChange(v);
          } catch (e) {
            setValue(!v);
            toast.add({ title: `Couldn't update ${label}`, description: (e as Error).message, variant: "error" });
          }
          setBusy(false);
        }}
      />
    </span>
  );
}
