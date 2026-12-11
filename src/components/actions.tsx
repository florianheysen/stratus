import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { forgetShapes } from "skullet";
import { Skeleton } from "skullet/react";
import { Badge, Button, Input, Select, Textarea, cn, useKumoToastManager } from "@cloudflare/kumo";
import {
  ArrowSquareOutIcon,
  ArrowUUpLeftIcon,
  ArrowClockwiseIcon,
  ChatsCircleIcon,
  DatabaseIcon,
  DiscordLogoIcon,
  GitBranchIcon,
  GlobeIcon,
  HardDrivesIcon,
  KeyIcon,
  LifebuoyIcon,
  RocketLaunchIcon,
  SignOutIcon,
  TerminalWindowIcon,
  UserCircleIcon,
  UserPlusIcon,
  UsersThreeIcon,
  BookOpenIcon,
} from "@phosphor-icons/react";
import { cf } from "../lib/cf";
import {
  attachDomain,
  bindingFor,
  createStore,
  mergeBindings,
  patchSettings,
  useAccountId,
  useDeployVersion,
  useDeployments,
  useMe,
  useProjects,
  useRoles,
  useTeam,
  useZones,
  zoneFor,
  type Binding,
  type Deployment,
  type ScriptSettings,
} from "../lib/data";
import { SAMPLE_DEPLOYMENTS, SAMPLE_ZONES } from "../lib/samples";
import { Avatar, StatusDot } from "./ui";
import { CopyField, FormDialog, Modal, OptionCards, slugify, useConfirm } from "./dialogs";

/* App-wide dialogs, opened from anywhere with useActions().open(...). */

export type StoreType = "D1" | "R2" | "KV";
type ActionMap = {
  createTeam: undefined;
  addDomain: { project?: string; onAdded?: (name: string, project: string) => void } | undefined;
  createStore: { type?: StoreType; onCreated?: (name: string, type: StoreType) => void } | undefined;
  cli: undefined;
  support: undefined;
  account: undefined;
  invite: { onInvited?: (emails: string[], role: string) => void } | undefined;
  redeploy: { deployment: Deployment };
  rollback: { project: string; target?: Deployment };
  promote: { deployment: Deployment };
};
type Name = keyof ActionMap;
interface Ctx {
  open: <N extends Name>(name: N, props?: ActionMap[N]) => void;
  logout: () => void;
}
const ActionsCtx = createContext<Ctx>({ open: () => {}, logout: () => {} });
export const useActions = () => useContext(ActionsCtx);

export async function signOut() {
  forgetShapes(); // remembered skeleton shapes describe this account
  await fetch("/api/auth/logout", { method: "POST", headers: { "x-stratus": "1" } }).catch(() => {});
}

export function ActionsProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<{ name: Name; props?: unknown; id: number } | null>(null);
  const [open, setOpen] = useState(false);
  const confirm = useConfirm();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const me = useMe().data;

  const ctx: Ctx = {
    open: (name, props) => { setCurrent((c) => ({ name, props, id: (c?.id ?? 0) + 1 })); setOpen(true); },
    logout: () =>
      void confirm({
        title: "Log out of Stratus?",
        description: `You're signed in as ${me?.user.email ?? "your Cloudflare account"}. Your Workers keep running. Stratus revokes its access token.`,
        confirmLabel: "Log out",
        icon: SignOutIcon,
        onConfirm: async () => {
          await signOut();
          qc.clear();
          navigate("/login", { replace: true });
        },
      }),
  };
  const common = { open, onOpenChange: setOpen };
  const p = (current?.props ?? {}) as object;

  return (
    <ActionsCtx.Provider value={ctx}>
      {children}
      {current?.name === "createTeam" && <CreateTeamDialog key={current.id} {...common} />}
      {current?.name === "addDomain" && <AddDomainDialog key={current.id} {...common} {...p} />}
      {current?.name === "createStore" && <CreateStoreDialog key={current.id} {...common} {...p} />}
      {current?.name === "cli" && <CliDialog key={current.id} {...common} />}
      {current?.name === "support" && <SupportDialog key={current.id} {...common} />}
      {current?.name === "account" && <AccountDialog key={current.id} {...common} />}
      {current?.name === "invite" && <InviteDialog key={current.id} {...common} {...p} />}
      {current?.name === "redeploy" && <RedeployDialog key={current.id} {...common} {...(p as { deployment: Deployment })} />}
      {current?.name === "rollback" && <RollbackDialog key={current.id} {...common} {...(p as { project: string })} />}
      {current?.name === "promote" && <PromoteDialog key={current.id} {...common} {...(p as { deployment: Deployment })} />}
    </ActionsCtx.Provider>
  );
}

type Common = { open: boolean; onOpenChange: (o: boolean) => void };

function LinkCard({ href, icon: Icon, title, description }: { href: string; icon: typeof GlobeIcon; title: string; description: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="flex items-start gap-3 rounded-lg p-3 ring-1 ring-kumo-hairline transition-colors duration-150 outline-none hover:bg-kumo-tint focus-visible:ring-2 focus-visible:ring-kumo-focus/50 active:bg-kumo-recessed"
    >
      <Icon size={18} className="mt-0.5 shrink-0 text-kumo-subtle" />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-medium text-kumo-strong">{title}</span>
        <span className="block text-xs text-kumo-subtle">{description}</span>
      </span>
      <ArrowSquareOutIcon size={14} className="mt-0.5 shrink-0 text-kumo-subtle" />
    </a>
  );
}

/** A list a dialog needs couldn't load. */
function LoadError({ error }: { error: unknown }) {
  return <p className="text-xs text-kumo-danger">{error instanceof Error ? error.message : String(error)}</p>;
}

/* ── Add account (accounts are created in Cloudflare) ── */
function CreateTeamDialog(props: Common) {
  return (
    <Modal
      {...props}
      icon={UsersThreeIcon}
      title="Add an account"
      description="Stratus teams are your Cloudflare accounts. Create one in Cloudflare, then sign in again to grant Stratus access to it."
      footer={
        <>
          <Button onClick={() => props.onOpenChange(false)}>Close</Button>
          <Button variant="primary" onClick={() => (location.href = "/login?reconnect=1")}>Sign in again</Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <LinkCard href="https://dash.cloudflare.com/sign-up" icon={UsersThreeIcon} title="Create a Cloudflare account" description="Free, no card needed for the Workers free plan." />
        <LinkCard href="https://dash.cloudflare.com/?to=/:account/members" icon={UserPlusIcon} title="Ask to join an account" description="An admin of an existing account can invite you." />
      </div>
    </Modal>
  );
}

/* ── Add domain (Workers custom domain) ── */
export function AddDomainDialog({ project, onAdded, ...props }: Common & { project?: string; onAdded?: (name: string, project: string) => void }) {
  const acc = useAccountId();
  const toast = useKumoToastManager();
  const qc = useQueryClient();
  const projects = useProjects().data ?? [];
  const zonesQ = useZones();
  const zones = zonesQ.data ?? [];
  const [name, setName] = useState("");
  const [proj, setProj] = useState(project ?? "");
  useEffect(() => { if (!proj && projects[0]) setProj(projects[0].name); }, [projects, proj]);
  const valid = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(name);
  const zone = valid ? zoneFor(name, zones) : undefined;

  return (
    <FormDialog
      {...props}
      icon={GlobeIcon}
      title="Add domain"
      description="Serve a Worker on a hostname of a zone in this account. Cloudflare creates the DNS record and the certificate."
      submitLabel="Add domain"
      canSubmit={valid && !!zone && !!proj}
      onSubmit={async () => {
        await attachDomain(acc, name, proj, zones);
        await qc.invalidateQueries({ queryKey: [acc, "domains"] });
        onAdded?.(name, proj);
        toast.add({ title: "Domain added", description: `${name} → ${proj}`, variant: "success" });
      }}
    >
      <div className="flex flex-col gap-4">
        <div>
          <Input autoFocus label="Hostname" placeholder={zones[0] ? `app.${zones[0].name}` : "app.example.com"} value={name} onChange={(e) => setName(e.target.value.toLowerCase().trim())} />
          <Skeleton id="actions:zones" data={zonesQ.data} sample={SAMPLE_ZONES} className="mt-1.5" error={zonesQ.error && <LoadError error={zonesQ.error} />}>
            {(zones) => (
              <p className={cn("text-xs", valid && !zone ? "text-kumo-danger" : "text-kumo-subtle")}>
                {!valid
                  ? zones.length
                    ? <>Zones in this account: {zones.slice(0, 4).map((z) => z.name).join(", ")}{zones.length > 4 ? "…" : ""}</>
                    : "No zone in this account yet. Add a domain to Cloudflare first."
                  : zone
                    ? <>Zone <span className="font-mono">{zone.name}</span> · DNS and SSL are managed for you</>
                    : "This hostname isn't in any zone of this account."}
              </p>
            )}
          </Skeleton>
        </div>
        {!project && (
          <Select className="w-full" label="Project" hideLabel={false} value={proj} onValueChange={(v) => setProj(String(v))} items={Object.fromEntries(projects.map((p) => [p.name, p.name]))} />
        )}
      </div>
    </FormDialog>
  );
}

/* ── Create D1 / R2 / KV ── */
export const storeTypes = [
  { value: "D1" as const, title: "D1", icon: DatabaseIcon, description: "Serverless SQLite. 5 GB free." },
  { value: "R2" as const, title: "R2", icon: HardDrivesIcon, description: "Object storage, zero egress fees. 10 GB free." },
  { value: "KV" as const, title: "KV", icon: KeyIcon, description: "Global low-latency key-value." },
];
const bindingName = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "STORE";

function CreateStoreDialog({ type: initial = "D1", onCreated, ...props }: Common & { type?: StoreType; onCreated?: (name: string, type: StoreType) => void }) {
  const acc = useAccountId();
  const toast = useKumoToastManager();
  const qc = useQueryClient();
  const projects = useProjects().data ?? [];
  const [type, setType] = useState<StoreType>(initial);
  const [name, setName] = useState("");
  const [region, setRegion] = useState("auto");
  const [connect, setConnect] = useState("none");
  const slug = slugify(name);
  const validName = type === "R2" ? /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(slug) : slug.length > 0;
  return (
    <FormDialog
      {...props}
      size="lg"
      icon={DatabaseIcon}
      title="Create a store"
      description="Creates the resource in your Cloudflare account and can bind it to a Worker."
      submitLabel={`Create ${type}`}
      canSubmit={validName}
      onSubmit={async () => {
        const res = (await createStore(acc, type, slug, { location: region === "auto" ? undefined : region })) as { uuid?: string; id?: string; name?: string };
        if (connect !== "none") {
          const settings = await cf<ScriptSettings>(`/accounts/${acc}/workers/scripts/${connect}/settings`);
          const store = { id: res.uuid ?? res.id ?? slug, name: slug, type };
          await patchSettings(acc, connect, { bindings: mergeBindings(settings.bindings, { upsert: bindingFor(store, bindingName(slug)) }) });
        }
        await qc.invalidateQueries({ queryKey: [acc] });
        onCreated?.(slug, type);
        toast.add({
          title: `${type} ${type === "R2" ? "bucket" : type === "KV" ? "namespace" : "database"} created`,
          description: connect !== "none" ? `${slug} is bound to ${connect} as ${bindingName(slug)}.` : slug,
          variant: "success",
        });
      }}
    >
      <div className="flex flex-col gap-4">
        <OptionCards label="Type" value={type} onChange={setType} options={storeTypes} columns={3} />
        <div>
          <Input label="Name" placeholder={type === "R2" ? "assets" : "app-db"} value={name} onChange={(e) => setName(e.target.value)} className="font-mono" />
          {slug && <p className={cn("mt-1.5 text-xs", validName ? "text-kumo-subtle" : "text-kumo-danger")}>{validName ? <>Created as <span className="font-mono">{slug}</span></> : "R2 bucket names need 3 to 63 lowercase letters, numbers or dashes."}</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {type !== "KV" ? (
            <Select className="w-full" label="Location" hideLabel={false} value={region} onValueChange={(v) => setRegion(String(v))} items={{ auto: "Automatic (nearest)", weur: "Western Europe", eeur: "Eastern Europe", enam: "Eastern North America", wnam: "Western North America", apac: "Asia-Pacific", oc: "Oceania" }} />
          ) : (
            <div />
          )}
          <Select className="w-full" label="Bind to Worker" hideLabel={false} value={connect} onValueChange={(v) => setConnect(String(v))} items={{ none: "Don't bind yet", ...Object.fromEntries(projects.map((p) => [p.name, p.name])) }} />
        </div>
      </div>
    </FormDialog>
  );
}

/* ── CLI (Wrangler) ── */
function CliDialog(props: Common) {
  const [pm, setPm] = useState<"npm" | "pnpm" | "bun">("npm");
  const x = { npm: "npx", pnpm: "pnpm dlx", bun: "bunx" }[pm];
  return (
    <Modal {...props} icon={TerminalWindowIcon} title="Deploy from your terminal" description="Stratus projects are Cloudflare Workers, so Wrangler deploys them. New versions show up here." size="lg" footer={<Button variant="primary" onClick={() => props.onOpenChange(false)}>Done</Button>}>
      <div className="mb-4 inline-flex rounded-lg bg-kumo-recessed p-0.5 ring-1 ring-kumo-hairline" role="tablist">
        {(["npm", "pnpm", "bun"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={pm === k} type="button" onClick={() => setPm(k)} className={pm === k ? "h-7 rounded-md bg-kumo-base px-3 text-xs font-medium text-kumo-strong shadow-xs ring-1 ring-kumo-line" : "h-7 rounded-md px-3 text-xs font-medium text-kumo-subtle hover:text-kumo-default"}>
            {k}
          </button>
        ))}
      </div>
      <ol className="flex flex-col gap-4">
        {[
          ["Create a project", `${pm === "npm" ? "npm create" : pm === "pnpm" ? "pnpm create" : "bun create"} cloudflare@latest`],
          ["Log in", `${x} wrangler login`],
          ["Deploy the current folder", `${x} wrangler deploy`],
          ["Upload a preview version", `${x} wrangler versions upload`],
          ["Tail live logs", `${x} wrangler tail`],
        ].map(([label, cmd], i) => (
          <li key={label} className="flex gap-3">
            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-kumo-recessed text-[11px] font-medium text-kumo-subtle ring-1 ring-kumo-hairline">{i + 1}</span>
            <CopyField className="min-w-0 flex-1" label={label} value={cmd} />
          </li>
        ))}
      </ol>
    </Modal>
  );
}

/* ── Support ── */
function SupportDialog(props: Common) {
  const acc = useAccountId();
  return (
    <Modal {...props} icon={LifebuoyIcon} title="Get help" description="Stratus runs on your Cloudflare account, so Cloudflare support covers it." footer={<Button variant="primary" onClick={() => props.onOpenChange(false)}>Done</Button>}>
      <div className="flex flex-col gap-2">
        <LinkCard href={`https://dash.cloudflare.com/${acc}/support`} icon={LifebuoyIcon} title="Open a support case" description="From your Cloudflare dashboard. Paid plans get faster replies." />
        <LinkCard href="https://community.cloudflare.com/c/developers/workers/40" icon={ChatsCircleIcon} title="Community forum" description="Search answers or ask the Workers community." />
        <LinkCard href="https://discord.cloudflare.com" icon={DiscordLogoIcon} title="Developers Discord" description="Chat with Cloudflare engineers and other developers." />
        <LinkCard href="https://developers.cloudflare.com/workers/" icon={BookOpenIcon} title="Workers docs" description="Guides, limits and API reference." />
      </div>
    </Modal>
  );
}

/* ── Account (Cloudflare user profile) ── */
function AccountDialog(props: Common) {
  const toast = useKumoToastManager();
  const qc = useQueryClient();
  const me = useMe().data;
  const [profile, setProfile] = useState<{ first_name?: string; last_name?: string; email: string; two_factor_authentication_enabled?: boolean } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  useEffect(() => {
    cf<{ first_name?: string; last_name?: string; email: string; two_factor_authentication_enabled?: boolean }>("/user")
      .then((u) => { setProfile(u); setFirst(u.first_name ?? ""); setLast(u.last_name ?? ""); })
      .catch((e) => setLoadError((e as Error).message));
  }, []);
  const name = [first, last].filter(Boolean).join(" ") || me?.user.name || me?.user.email || "";
  const dirty = !!profile && (first !== (profile.first_name ?? "") || last !== (profile.last_name ?? ""));
  return (
    <FormDialog
      {...props}
      icon={UserCircleIcon}
      title="Account settings"
      description="Your Cloudflare profile."
      submitLabel="Save changes"
      canSubmit={dirty}
      onSubmit={async () => {
        await cf("/user", { method: "PATCH", body: { first_name: first, last_name: last } });
        qc.invalidateQueries({ queryKey: ["me"] });
        toast.add({ title: "Profile updated", variant: "success" });
      }}
      extraFooter={<a href="https://dash.cloudflare.com/profile" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] text-kumo-link hover:underline">Security & 2FA <ArrowSquareOutIcon size={12} /></a>}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Avatar name={name || "?"} size={48} />
          <div className="min-w-0 text-[13px]">
            <div className="truncate font-medium text-kumo-strong">{name || "Your name"}</div>
            <div className="truncate text-kumo-subtle">{profile?.email ?? me?.user.email}</div>
          </div>
          {!loadError && (
            <Skeleton loading={!profile} className="ml-auto">
              <Badge variant={profile?.two_factor_authentication_enabled ? "success" : "neutral"}>{profile?.two_factor_authentication_enabled ? "2FA on" : "2FA off"}</Badge>
            </Skeleton>
          )}
        </div>
        {loadError ? (
          <p className="rounded-lg bg-kumo-recessed p-3 text-[13px] text-kumo-subtle ring-1 ring-kumo-hairline">Profile editing needs the user details scope. {loadError}</p>
        ) : (
          <Skeleton loading={!profile}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="First name" value={first} onChange={(e) => setFirst(e.target.value)} />
              <Input label="Last name" value={last} onChange={(e) => setLast(e.target.value)} />
            </div>
          </Skeleton>
        )}
        <Input label="Email" value={profile?.email ?? me?.user.email ?? ""} readOnly disabled />
      </div>
    </FormDialog>
  );
}

/* ── Invite members ── */
function InviteDialog({ onInvited, ...props }: Common & { onInvited?: (emails: string[], role: string) => void }) {
  const acc = useAccountId();
  const toast = useKumoToastManager();
  const qc = useQueryClient();
  const { team } = useTeam();
  const rolesQ = useRoles();
  const roles = rolesQ.data ?? [];
  const [raw, setRaw] = useState("");
  const [role, setRole] = useState("");
  useEffect(() => {
    if (!role && roles.length) setRole((roles.find((r) => /administrator read only/i.test(r.name)) ?? roles.find((r) => !/super/i.test(r.name)) ?? roles[0]).id);
  }, [roles, role]);
  const emails = raw.split(/[\s,;]+/).filter(Boolean);
  const invalid = emails.filter((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  return (
    <FormDialog
      {...props}
      icon={UserPlusIcon}
      title="Invite members"
      description={`Cloudflare emails them an invite to join ${team?.name ?? "this account"}.`}
      submitLabel={emails.length > 1 ? `Send ${emails.length} invites` : "Send invite"}
      canSubmit={emails.length > 0 && invalid.length === 0 && !!role}
      onSubmit={async () => {
        for (const email of emails) await cf(`/accounts/${acc}/members`, { method: "POST", body: { email, roles: [role], status: "pending" } });
        await qc.invalidateQueries({ queryKey: [acc, "members"] });
        onInvited?.(emails, roles.find((r) => r.id === role)?.name ?? "");
        toast.add({ title: emails.length > 1 ? `${emails.length} invites sent` : "Invite sent", description: emails.join(", "), variant: "success" });
      }}
    >
      <div className="flex flex-col gap-4">
        <div>
          <Textarea autoFocus label="Email addresses" placeholder="ana@example.com, leo@example.com" rows={3} value={raw} onValueChange={setRaw} />
          {invalid.length > 0 && <p className="mt-1.5 text-xs text-kumo-danger">Check {invalid.join(", ")}</p>}
        </div>
        <Skeleton loading={rolesQ.isLoading} error={rolesQ.error && <LoadError error={rolesQ.error} />}>
          <Select className="w-full" label="Role" hideLabel={false} value={role} onValueChange={(v) => setRole(String(v))} items={Object.fromEntries(roles.map((r) => [r.id, r.name]))} disabled={!roles.length} />
          <p className="mt-1.5 min-h-4 text-xs text-kumo-subtle">{rolesQ.isLoading ? "Can see everything in the account, but can't change anything." : roles.find((r) => r.id === role)?.description}</p>
        </Skeleton>
      </div>
    </FormDialog>
  );
}

/* ── Deployment actions (Worker versions) ── */
function DeploymentCard({ d, selected, onSelect }: { d: Deployment; selected?: boolean; onSelect?: () => void }) {
  const El = onSelect ? "button" : "div";
  return (
    <El
      type={onSelect ? "button" : undefined}
      onClick={onSelect}
      className={cn(
        "flex w-full items-start gap-3 rounded-lg p-3 text-left ring-1 transition-[background-color,box-shadow] duration-150",
        onSelect && "outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50",
        selected ? "bg-kumo-base ring-2 ring-kumo-brand" : onSelect ? "ring-kumo-hairline hover:bg-kumo-tint active:bg-kumo-recessed" : "bg-kumo-elevated ring-kumo-hairline",
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-mono text-xs text-kumo-strong">{d.id.slice(0, 8)}</span>
          {d.current && <Badge variant="blue">{d.percentage === 100 ? "Current" : `Live ${d.percentage}%`}</Badge>}
        </div>
        <div className="mt-1 flex items-center gap-1.5 truncate text-xs text-kumo-subtle">
          <GitBranchIcon className="shrink-0" /> <span className="font-mono">{d.branch}</span> · <span className="truncate">{d.commitMessage}</span>
        </div>
      </div>
      <div className="shrink-0 text-right">
        <StatusDot state={d.state} />
        <div className="mt-1 text-xs text-kumo-subtle">{d.created}</div>
      </div>
    </El>
  );
}

function RedeployDialog({ deployment: d, ...props }: Common & { deployment: Deployment }) {
  const toast = useKumoToastManager();
  const deploy = useDeployVersion();
  const [message, setMessage] = useState("");
  return (
    <FormDialog
      {...props}
      size="lg"
      icon={ArrowClockwiseIcon}
      title="Redeploy"
      description="Deploys this exact version to 100% of traffic again. Workers don't rebuild: the uploaded code is reused."
      submitLabel="Redeploy"
      onSubmit={async () => {
        await deploy.mutateAsync({ project: d.project, versionId: d.id, message: message || "Redeploy from Stratus" });
        toast.add({ title: "Redeployed", description: `${d.project} serves ${d.id.slice(0, 8)}`, variant: "success" });
      }}
    >
      <div className="flex flex-col gap-4">
        <DeploymentCard d={d} />
        <Input label="Deployment message (optional)" placeholder="Why are you redeploying?" value={message} onChange={(e) => setMessage(e.target.value)} />
      </div>
    </FormDialog>
  );
}

function RollbackDialog({ project, target, ...props }: Common & { project: string; target?: Deployment }) {
  const toast = useKumoToastManager();
  const deploy = useDeployVersion();
  const q = useDeployments(project);
  const all = q.data ?? [];
  const versions = (all: Deployment[]) => {
    const candidates = all.filter((d) => !d.current).slice(0, 5);
    return { current: all.find((d) => d.current), candidates, list: target && !candidates.some((c) => c.id === target.id) ? [target, ...candidates] : candidates };
  };
  const { candidates } = versions(all);
  const [pick, setPick] = useState<string | undefined>(target?.id);
  useEffect(() => { if (!pick && candidates[0]) setPick(candidates[0].id); }, [candidates, pick]);
  const chosen = all.find((d) => d.id === pick) ?? target;
  return (
    <FormDialog
      {...props}
      size="lg"
      icon={ArrowUUpLeftIcon}
      title="Instant Rollback"
      description="Visitors get the chosen version right away. No rebuild, no downtime."
      submitLabel="Roll back"
      canSubmit={!!chosen && !chosen.current}
      onSubmit={async () => {
        await deploy.mutateAsync({ project, versionId: chosen!.id, message: `Rollback to ${chosen!.id.slice(0, 8)}` });
        toast.add({ title: "Rolled back", description: `${project} now serves ${chosen!.id.slice(0, 8)}.`, variant: "success" });
      }}
    >
      <Skeleton id="actions:rollback" data={q.data} sample={SAMPLE_DEPLOYMENTS} error={q.error && <LoadError error={q.error} />}>
        {(all) => {
          const { current, list } = versions(all);
          return (
            <div className="flex flex-col gap-4">
              {current && (
                <div>
                  <div className="mb-1.5 text-[13px] font-medium text-kumo-default">Current production</div>
                  <DeploymentCard d={current} />
                </div>
              )}
              <div>
                <div className="mb-1.5 text-[13px] font-medium text-kumo-default">Roll back to</div>
                {list.length === 0 ? (
                  <p className="rounded-lg bg-kumo-recessed p-3 text-[13px] text-kumo-subtle ring-1 ring-kumo-hairline">No earlier version to roll back to.</p>
                ) : (
                  <div className="flex flex-col gap-2" role="radiogroup">
                    {list.map((d) => <DeploymentCard key={d.id} d={d} selected={pick === d.id} onSelect={() => setPick(d.id)} />)}
                  </div>
                )}
              </div>
            </div>
          );
        }}
      </Skeleton>
    </FormDialog>
  );
}

function PromoteDialog({ deployment: d, ...props }: Common & { deployment: Deployment }) {
  const toast = useKumoToastManager();
  const deploy = useDeployVersion();
  return (
    <FormDialog
      {...props}
      size="lg"
      icon={RocketLaunchIcon}
      title="Promote to Production"
      description={<>This version will serve 100% of the traffic of <span className="font-medium text-kumo-default">{d.project}</span>, on every route and custom domain.</>}
      submitLabel="Promote"
      onSubmit={async () => {
        await deploy.mutateAsync({ project: d.project, versionId: d.id, message: "Promoted from Stratus" });
        toast.add({ title: "Promoted to Production", description: `${d.id.slice(0, 8)} is live.`, variant: "success" });
      }}
    >
      <DeploymentCard d={d} />
    </FormDialog>
  );
}

export type { Binding };
