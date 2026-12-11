import { useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { cf } from "../lib/cf";
import { Badge, Button, Input, Select, SensitiveInput } from "@cloudflare/kumo";
import { Skeleton } from "skullet/react";
import { ArrowLeftIcon, ArrowRightIcon, ArrowSquareOutIcon, CaretDownIcon, CheckCircleIcon, CodeIcon, GithubLogoIcon, PlusIcon, WarningIcon, XIcon } from "@phosphor-icons/react";
import { templates, uploadWorker, useTeams, validWorkerName, workersDev } from "../lib/data";
import { BusyLabel, Page, PageTitle, Panel, ProjectIcon } from "../components/ui";

function useAccount() {
  const [params] = useSearchParams();
  const teams = useTeams().data ?? [];
  const wanted = params.get("account") ?? localStorage.getItem("account") ?? "";
  return teams.find((t) => t.id === wanted) ?? teams[0];
}

/** Step 1: start from a template, or import a Git repository through Workers Builds. */
export function NewProject() {
  const account = useAccount();
  return (
    <Page className="max-w-[1080px]">
      <PageTitle title="Create a project" description="Deploy a new Worker from a template in one click, or connect a Git repository." />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Panel title="Start from a template">
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            {templates.map((t) => (
              <Link key={t.id} to={`/new/import?template=${t.id}${account ? `&account=${account.id}` : ""}`} className="group overflow-hidden rounded-lg ring-1 ring-kumo-hairline transition-shadow hover:shadow-md">
                <div className="flex aspect-[16/8] items-center justify-center border-b border-kumo-hairline bg-kumo-recessed"><ProjectIcon name={t.name} size={36} plain /></div>
                <div className="px-3 py-2.5">
                  <div className="flex items-center justify-between text-[13px] font-medium text-kumo-strong">
                    {t.name} <ArrowRightIcon size={12} className="text-kumo-inactive transition-transform group-hover:translate-x-0.5 group-hover:text-kumo-default" />
                  </div>
                  <div className="mt-0.5 text-xs text-kumo-subtle">{t.description}</div>
                </div>
              </Link>
            ))}
          </div>
        </Panel>

        <div className="flex flex-col gap-6">
          <Panel title="Import Git repository" pill={<span className="flex items-center gap-1"><GithubLogoIcon /> GitHub · GitLab</span>}>
            <div className="flex flex-col gap-3 p-4 text-[13px] text-kumo-subtle">
              <p>Workers Builds clones your repository, builds it on every push and uploads a new version. It shows up here like any other deployment.</p>
              <p>Connecting a Git provider is done once, in Cloudflare.</p>
              <a
                href={account ? `https://dash.cloudflare.com/${account.id}/workers-and-pages/create` : "https://dash.cloudflare.com/?to=/:account/workers-and-pages/create"}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 w-fit items-center gap-2 rounded-lg bg-kumo-brand px-3 font-medium text-white hover:brightness-110"
              >
                <GithubLogoIcon /> Import a repository <ArrowSquareOutIcon size={12} />
              </a>
            </div>
          </Panel>
          <Panel title="Blank Worker">
            <div className="flex items-center gap-3 p-4">
              <CodeIcon size={20} className="shrink-0 text-kumo-subtle" />
              <p className="flex-1 text-[13px] text-kumo-subtle">Write your own code in the editor and deploy it.</p>
              <Link to={`/new/import?template=blank${account ? `&account=${account.id}` : ""}`}><Button>Start</Button></Link>
            </div>
          </Panel>
        </div>
      </div>
    </Page>
  );
}

const blank = { id: "blank", name: "Blank Worker", description: "", code: `export default {\n  async fetch(request, env, ctx) {\n    return new Response("Hello world");\n  },\n};\n` };

/** Step 2: configure → deploy → done. */
export function ImportProject() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const teamsQ = useTeams();
  const teams = teamsQ.data ?? [];
  const defaultAccount = useAccount();
  const tpl = templates.find((t) => t.id === params.get("template")) ?? blank;
  const [accountId, setAccountId] = useState<string>("");
  const account = teams.find((t) => t.id === accountId) ?? defaultAccount;
  const existing = useProjectsFor(account?.id);
  const [name, setName] = useState(tpl.id === "blank" ? "my-worker" : `${tpl.id}-${Math.random().toString(36).slice(2, 6)}`);
  const [code, setCode] = useState(tpl.code);
  const [phase, setPhase] = useState<"configure" | "deploying" | "done">("configure");
  const [error, setError] = useState<string | null>(null);
  const [vars, setVars] = useState<{ key: string; value: string }[]>([]);
  const [envKey, setEnvKey] = useState("");
  const [envValue, setEnvValue] = useState("");
  const subQ = useSubdomainFor(account?.id);
  const sub = subQ.data || undefined;

  const taken = existing.includes(name);
  const nameOk = validWorkerName(name) && !taken;

  const deploy = async () => {
    if (!account) return;
    setPhase("deploying");
    setError(null);
    try {
      await uploadWorker(account.id, name, code, Object.fromEntries(vars.map((v) => [v.key, v.value])));
      await qc.invalidateQueries({ queryKey: [account.id] });
      setPhase("done");
    } catch (e) {
      setError((e as Error).message);
      setPhase("configure");
    }
  };

  if (phase === "done" && account) {
    const host = workersDev(name, sub);
    return (
      <Page className="flex max-w-[560px] flex-col items-center pt-16 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-kumo-success/10 ring-1 ring-kumo-success/30">
          <CheckCircleIcon size={28} weight="fill" className="text-kumo-success" />
        </span>
        <h1 className="mt-4 text-[22px] font-semibold tracking-[-0.01em] text-kumo-strong">Your project is live</h1>
        <p className="mt-1 text-[13px] text-kumo-subtle">{name} is deployed on Cloudflare's network. The workers.dev URL can take a minute to answer the first time.</p>
        <div className="mt-8 flex w-full items-center gap-3 rounded-lg bg-kumo-base p-4 text-left ring-1 ring-kumo-hairline">
          <ProjectIcon name={name} size={36} plain />
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium text-kumo-strong">{name}</div>
            <a href={`https://${host}`} target="_blank" rel="noreferrer" className="block truncate text-xs text-kumo-link hover:underline">{host}</a>
          </div>
          <Badge variant="success" appearance="dot">Ready</Badge>
        </div>
        <div className="mt-6 flex gap-2">
          <Button onClick={() => navigate(`/${account.id}`)}>Go to dashboard</Button>
          <Button variant="primary" onClick={() => navigate(`/${account.id}/${name}`)}>Open project</Button>
        </div>
      </Page>
    );
  }

  const lines = code.split("\n").length;
  return (
    <Page className="max-w-[760px]">
      <Link to="/new" className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-kumo-subtle hover:text-kumo-default">
        <ArrowLeftIcon size={12} /> Create a project
      </Link>
      <PageTitle title="Configure your project" description={tpl.id === "blank" ? "Name your Worker, write its code, then deploy." : `Template: ${tpl.name}. Edit anything, then deploy.`} />

      <div className="flex flex-col gap-4">
        <Panel title="General">
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Skeleton loading={teamsQ.isLoading}>
              <Select className="w-full" label="Account" hideLabel={false} value={account?.id ?? ""} onValueChange={(v) => setAccountId(String(v))} items={Object.fromEntries(teams.map((t) => [t.id, t.name]))} />
            </Skeleton>
            <div>
              <Input label="Project name" value={name} onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} className="font-mono" />
              <Skeleton loading={teamsQ.isLoading || subQ.isLoading} className="mt-1.5">
                <p className={`text-xs ${nameOk ? "text-kumo-subtle" : "text-kumo-danger"}`}>
                  {taken ? "A Worker with this name already exists." : !validWorkerName(name) ? "Lowercase letters, numbers and dashes, up to 63 characters." : workersDev(name, sub)}
                </p>
              </Skeleton>
            </div>
          </div>
        </Panel>

        <Collapse label="Code" hint={`index.js · ${lines} lines`} defaultOpen={tpl.id === "blank"}>
          <div className="flex overflow-hidden bg-kumo-recessed font-mono text-xs leading-5 focus-within:ring-2 focus-within:ring-kumo-focus/50 focus-within:ring-inset">
            <div aria-hidden className="select-none border-r border-kumo-hairline px-2.5 py-3 text-right text-kumo-inactive">
              {Array.from({ length: lines }, (_, i) => <div key={i}>{i + 1}</div>)}
            </div>
            <textarea aria-label="Worker code" value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} rows={Math.max(10, lines)} className="min-w-0 flex-1 resize-none bg-transparent px-3 py-3 whitespace-pre text-kumo-strong outline-none" />
          </div>
        </Collapse>
        <Collapse label="Environment variables" hint={vars.length ? `${vars.length} variable${vars.length > 1 ? "s" : ""}` : "None"}>
          {vars.length > 0 && (
            <ul className="divide-y divide-kumo-hairline border-b border-kumo-hairline">
              {vars.map((v) => (
                <li key={v.key} className="flex items-center gap-3 py-2 pr-2 pl-4 text-[13px]">
                  <span className="min-w-0 flex-1 truncate font-mono text-kumo-strong">{v.key}</span>
                  <span className="font-mono text-xs text-kumo-subtle">••••••</span>
                  <Button size="sm" variant="ghost" shape="square" icon={XIcon} aria-label={`Remove ${v.key}`} onClick={() => setVars((l) => l.filter((x) => x.key !== v.key))} />
                </li>
              ))}
            </ul>
          )}
          <form
            className="grid items-end gap-2 p-4 sm:grid-cols-[1fr_1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              if (!envKey || vars.some((v) => v.key === envKey)) return;
              setVars((l) => [...l, { key: envKey, value: envValue }]);
              setEnvKey("");
              setEnvValue("");
            }}
          >
            <Input label="Name" placeholder="API_URL" className="font-mono" value={envKey} onChange={(e) => setEnvKey(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_"))} />
            <SensitiveInput label="Value" placeholder="Value" value={envValue} onValueChange={setEnvValue} />
            <Button type="submit" icon={PlusIcon} disabled={!envKey || vars.some((v) => v.key === envKey)}>Add</Button>
          </form>
          <p className="px-4 pb-3 text-xs text-kumo-subtle">Stored as plain text variables. Add secrets later in the project settings.</p>
        </Collapse>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-lg bg-kumo-danger/8 px-3 py-2.5 text-[13px] text-kumo-danger ring-1 ring-kumo-danger/30">
            <WarningIcon size={16} className="mt-0.5 shrink-0" /> <span className="min-w-0 break-words">{error}</span>
          </div>
        )}

        <div className="sticky bottom-0 z-[4] -mx-4 border-t border-kumo-hairline bg-kumo-canvas/90 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-md sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
          <Button variant="primary" size="lg" className="w-full justify-center" disabled={!nameOk || !account || phase === "deploying" || !code.trim()} onClick={deploy}>
            <BusyLabel busy={phase === "deploying"}>Deploy</BusyLabel>
          </Button>
        </div>
      </div>
    </Page>
  );
}

/* Queries scoped to an explicit account (the /new routes have no :team param). */
function useProjectsFor(account?: string) {
  const q = useQuery({
    queryKey: [account, "scripts"],
    enabled: !!account,
    queryFn: () => cf<{ id: string }[]>(`/accounts/${account}/workers/scripts`),
  });
  return (q.data ?? []).map((s) => s.id);
}
function useSubdomainFor(account?: string) {
  return useQuery({
    queryKey: [account, "subdomain"],
    enabled: !!account,
    staleTime: Infinity,
    queryFn: () => cf<{ subdomain: string }>(`/accounts/${account}/workers/subdomain`).then((r) => r.subdomain).catch(() => ""),
  });
}

function Collapse({ label, hint, children, defaultOpen }: { label: string; hint?: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <div className="overflow-hidden rounded-lg bg-kumo-base ring-1 ring-kumo-hairline">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex h-12 w-full items-center gap-2.5 px-4 text-left hover:bg-kumo-tint active:bg-kumo-tint">
        <CaretDownIcon size={12} className={open ? "text-kumo-subtle" : "-rotate-90 text-kumo-subtle"} />
        <span className="text-[13px] font-medium text-kumo-strong">{label}</span>
        {hint && <span className="ml-auto hidden truncate font-mono text-xs text-kumo-subtle sm:block">{hint}</span>}
      </button>
      {open && <div className="border-t border-kumo-hairline">{children}</div>}
    </div>
  );
}
