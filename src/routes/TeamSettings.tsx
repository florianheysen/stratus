import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Checkbox, DropdownMenu, Input, Select, cn, useKumoToastManager } from "@cloudflare/kumo";
import { Skeleton } from "skullet/react";
import { ArrowSquareOutIcon, DotsThreeIcon, EnvelopeSimpleIcon, KeyIcon, MagnifyingGlassIcon, PlusIcon, UserMinusIcon } from "@phosphor-icons/react";
import { ago, cf } from "../lib/cf";
import { useMe, useMembers, usePermissionGroups, useRoles, useTeam, useTokens, type ApiToken, type Member } from "../lib/data";
import { SAMPLE_MEMBERS, SAMPLE_TOKENS } from "../lib/samples";
import { Avatar, BusyLabel, ErrorState, Page, PageTitle, Section, SettingRow } from "../components/ui";
import { useActions } from "../components/actions";
import { CopyField, FormDialog, OptionCards, useConfirm } from "../components/dialogs";

const tabs = [
  { slug: "", label: "General" },
  { slug: "members", label: "Members" },
  { slug: "billing", label: "Billing" },
  { slug: "tokens", label: "API tokens" },
];

export function TeamSettings() {
  const { team, accountId } = useTeam();
  const { pathname } = useLocation();
  const base = `/${accountId}/settings`;
  const active = pathname.slice(base.length).replace(/^\//, "");

  return (
    <Page>
      <PageTitle title="Account settings" description={team ? `Manage ${team.name}.` : undefined} />
      <div className="grid gap-6 md:grid-cols-[180px_minmax(0,1fr)] md:gap-8">
        <nav className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto border-b border-kumo-hairline px-4 pb-3 md:sticky md:top-[74px] md:mx-0 md:flex-col md:gap-0.5 md:self-start md:border-0 md:px-0 md:pb-0" aria-label="Settings">
          {tabs.map((t) => (
            <Link
              key={t.slug}
              to={t.slug ? `${base}/${t.slug}` : base}
              aria-current={active === t.slug ? "page" : undefined}
              className={cn("shrink-0 rounded-lg px-3 py-1.5 text-[14px] font-medium whitespace-nowrap transition-colors duration-150 active:duration-0 md:text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-kumo-focus/50", active === t.slug ? "bg-kumo-recessed text-kumo-strong shadow-[inset_0_0_0_1px_var(--color-kumo-hairline)]" : "text-kumo-subtle hover:bg-kumo-tint hover:text-kumo-default active:bg-kumo-recessed")}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <div className="flex min-w-0 flex-col gap-10">
          {active === "members" && <Members account={accountId} />}
          {active === "billing" && <Billing account={accountId} />}
          {active === "tokens" && <Tokens account={accountId} />}
          {active === "" && team && <General key={team.id} account={accountId} name={team.name} />}
        </div>
      </div>
    </Page>
  );
}

/* ── Members ── */
function Members({ account }: { account: string }) {
  const actions = useActions();
  const confirm = useConfirm();
  const toast = useKumoToastManager();
  const qc = useQueryClient();
  const me = useMe().data;
  const members = useMembers();
  const roles = useRoles().data ?? [];
  const refresh = () => qc.invalidateQueries({ queryKey: [account, "members"] });

  const changeRole = (m: Member, roleId: string) => {
    const role = roles.find((r) => r.id === roleId);
    if (!role) return;
    confirm({
      title: `Give ${m.name} the ${role.name} role?`,
      description: role.description || "Their current roles are replaced by this one.",
      confirmLabel: "Change role",
      onConfirm: async () => {
        await cf(`/accounts/${account}/members/${m.id}`, { method: "PUT", body: { roles: [{ id: roleId }] } });
        await refresh();
      },
      success: { title: "Role updated", description: `${m.name} is now ${role.name}.` },
    });
  };

  return (
    <Section
      title="Members"
      toolbar={!members.error && <Skeleton loading={!members.data}><span className="text-[13px] text-kumo-subtle">{(members.data ?? SAMPLE_MEMBERS).length} members</span></Skeleton>}
      action={<Button size="sm" variant="primary" icon={PlusIcon} onClick={() => actions.open("invite", { onInvited: () => refresh() })}>Invite member</Button>}
    >
      {members.error ? (
        <ErrorState error={members.error} onRetry={() => members.refetch()} className="p-4" />
      ) : (
        <Skeleton id="settings:members" data={members.data} sample={SAMPLE_MEMBERS}>
          {(list) => list.map((m) => {
            const self = !!me && m.email.toLowerCase() === me.user.email?.toLowerCase();
            const pending = m.status === "pending";
            const roleId = m.roles[0]?.id ?? "";
            return (
              <div key={m.id} className="flex items-center gap-3 border-b border-kumo-hairline py-3 pr-2 pl-4 last:border-b-0 sm:px-5">
                <Avatar name={m.name} size={30} className={pending ? "opacity-50" : undefined} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 truncate text-[14px] font-medium text-kumo-strong sm:text-[13px]">
                    <span className="truncate">{m.name}</span> {self && <span className="text-xs font-normal text-kumo-subtle">(you)</span>}
                    {pending && <Badge variant="warning">Pending</Badge>}
                  </div>
                  <div className="truncate text-xs text-kumo-subtle">{m.email}</div>
                </div>
                {m.roles.length > 1 ? (
                  <span className="hidden max-w-48 truncate text-xs text-kumo-subtle sm:block" title={m.roles.map((r) => r.name).join(", ")}>{m.roles.length} roles</span>
                ) : (
                  <Select
                    size="sm"
                    className="w-[140px] sm:w-44"
                    value={roleId}
                    disabled={self || roles.length === 0}
                    onValueChange={(v) => String(v) !== roleId && changeRole(m, String(v))}
                    items={Object.fromEntries([...(roleId && !roles.some((r) => r.id === roleId) ? [[roleId, m.roles[0].name]] : []), ...roles.map((r) => [r.id, r.name])])}
                  />
                )}
                <DropdownMenu>
                  <DropdownMenu.Trigger render={<Button size="sm" variant="ghost" shape="square" icon={DotsThreeIcon} aria-label={`${m.name} actions`} />} />
                  <DropdownMenu.Content className="min-w-48">
                    <DropdownMenu.Item icon={EnvelopeSimpleIcon} onClick={() => { navigator.clipboard?.writeText(m.email); toast.add({ title: "Email copied", description: m.email, variant: "info" }); }}>Copy email</DropdownMenu.Item>
                    {!self && (
                      <>
                        <DropdownMenu.Separator />
                        <DropdownMenu.Item
                          variant="danger"
                          icon={UserMinusIcon}
                          onClick={() =>
                            confirm({
                              title: pending ? `Cancel invite for ${m.email}?` : `Remove ${m.name}?`,
                              description: pending ? "The invite stops working." : "They lose access to this account right away. Their Workers keep running.",
                              danger: true,
                              confirmLabel: pending ? "Cancel invite" : "Remove member",
                              onConfirm: async () => {
                                await cf(`/accounts/${account}/members/${m.id}`, { method: "DELETE" });
                                await refresh();
                              },
                              success: { title: pending ? "Invite cancelled" : "Member removed", description: m.email },
                            })
                          }
                        >
                          {pending ? "Cancel invite" : "Remove from account"}
                        </DropdownMenu.Item>
                      </>
                    )}
                  </DropdownMenu.Content>
                </DropdownMenu>
              </div>
            );
          })}
        </Skeleton>
      )}
    </Section>
  );
}

/* ── Billing ── */
type Subscription = { id: string; state?: string; price?: number; currency?: string; frequency?: string; current_period_end?: string; rate_plan?: { public_name?: string; id?: string }; product?: { name?: string; public_name?: string } };
const SAMPLE_SUBSCRIPTIONS: Subscription[] = [{ id: "s", state: "Paid", price: 5, currency: "USD", frequency: "monthly", current_period_end: "2026-01-01T00:00:00.000Z", rate_plan: { public_name: "Workers Paid" } }];
function Billing({ account }: { account: string }) {
  const subs = useQuery({
    queryKey: [account, "subscriptions"],
    queryFn: () => cf<Subscription[]>(`/accounts/${account}/subscriptions`),
  });
  const dash = `https://dash.cloudflare.com/${account}/billing`;
  return (
    <>
      <Section title="Subscriptions" description="Read from your Cloudflare account. Payment methods and invoices are handled by Cloudflare." action={<a href={dash} target="_blank" rel="noreferrer"><Button size="sm" icon={ArrowSquareOutIcon}>Open billing</Button></a>}>
        {subs.error ? (
          <ErrorState error={subs.error} onRetry={() => subs.refetch()} className="p-4" />
        ) : (
          <Skeleton id="settings:subscriptions" data={subs.data} sample={SAMPLE_SUBSCRIPTIONS}>
            {(list) =>
              list.length === 0 ? (
                <SettingRow label={<span className="flex items-center gap-2">Free <Badge variant="success">Active</Badge></span>} description="Workers Free: 100k requests per day, 10 ms CPU per request.">
                  <a href={`https://dash.cloudflare.com/${account}/workers/plans`} target="_blank" rel="noreferrer"><Button size="sm" variant="primary">Upgrade</Button></a>
                </SettingRow>
              ) : (
                list.map((s) => (
                  <SettingRow
                    key={s.id}
                    label={<span className="flex items-center gap-2">{s.rate_plan?.public_name ?? s.product?.public_name ?? s.product?.name ?? "Subscription"} {s.state && <Badge variant={s.state === "Paid" || s.state === "Trial" ? "success" : "outline"}>{s.state}</Badge>}</span>}
                    description={[s.frequency, s.current_period_end && `renews ${new Date(s.current_period_end).toLocaleDateString()}`].filter(Boolean).join(" · ") || undefined}
                  >
                    {s.price != null && <span className="text-[13px] text-kumo-default tabular-nums">{new Intl.NumberFormat(undefined, { style: "currency", currency: s.currency || "USD" }).format(s.price)}</span>}
                  </SettingRow>
                ))
              )
            }
          </Skeleton>
        )}
      </Section>
    </>
  );
}

/* ── API tokens ── */
const presets: Record<string, { title: string; description: string; groups: string[] }> = {
  deploy: { title: "Deploy Workers", description: "Upload and deploy Workers, read logs.", groups: ["Workers Scripts Write", "Workers Tail Read", "Account Settings Read"] },
  storage: { title: "Workers + storage", description: "Workers, D1, R2 and KV.", groups: ["Workers Scripts Write", "D1 Write", "Workers R2 Storage Write", "Workers KV Storage Write", "Account Settings Read"] },
  read: { title: "Read only", description: "Read Workers, analytics and settings.", groups: ["Workers Scripts Read", "Account Analytics Read", "Account Settings Read"] },
  custom: { title: "Custom", description: "Pick permission groups yourself.", groups: [] },
};

const SAMPLE_GROUPS = ["Workers Scripts Write", "Workers Tail Read", "D1 Write", "Workers KV Storage Write", "Account Settings Read", "Account Analytics Read"].map((name, i) => ({ id: `g${i}`, name, scopes: [] as string[] }));

function Tokens({ account }: { account: string }) {
  const toast = useKumoToastManager();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const tokens = useTokens();
  const groups = usePermissionGroups();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [preset, setPreset] = useState("deploy");
  const [custom, setCustom] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [expires, setExpires] = useState("90");
  const [created, setCreated] = useState<string | null>(null);
  const change = (o: boolean) => { setOpen(o); if (!o) setTimeout(() => { setCreated(null); setName(""); setCustom([]); setSearch(""); }, 200); };
  const byName = useMemo(() => new Map((groups.data ?? []).map((g) => [g.name, g.id])), [groups.data]);
  const chosen = preset === "custom" ? custom : presets[preset].groups.map((n) => byName.get(n)).filter((x): x is string => !!x);
  const missing = preset === "custom" || !groups.data ? [] : presets[preset].groups.filter((n) => !byName.has(n));
  const describe = (t: ApiToken) => [t.issued_on && `Created ${ago(t.issued_on)}`, `Last used ${t.last_used_on ? ago(t.last_used_on) : "never"}`, `Expires ${t.expires_on ? new Date(t.expires_on).toLocaleDateString() : "never"}`].filter(Boolean).join(" · ");

  return (
    <Section title="Account API tokens" description="Tokens owned by the account, for CI and the Wrangler CLI." action={<Button size="sm" icon={PlusIcon} onClick={() => setOpen(true)}>Create token</Button>}>
      {tokens.error ? (
        <ErrorState error={tokens.error} onRetry={() => tokens.refetch()} className="p-4" />
      ) : (
        <Skeleton id="settings:tokens" data={tokens.data} sample={SAMPLE_TOKENS}>
          {(list) =>
            list.length === 0 ? (
              <div className="px-5 py-10 text-center text-[13px] text-kumo-subtle">No account tokens. Create one to deploy from CI.</div>
            ) : (
              list.map((t) => (
                <SettingRow key={t.id} label={<span className="flex items-center gap-2"><KeyIcon className="text-kumo-subtle" /> {t.name} <Badge variant={t.status === "active" ? "outline" : "warning"}>{t.status}</Badge></span>} description={describe(t)}>
                  <Button
                    size="sm"
                    variant="secondary-destructive"
                    onClick={() =>
                      confirm({
                        title: `Revoke ${t.name}?`,
                        description: "Scripts and CI jobs using this token will fail right away. This can't be undone.",
                        danger: true,
                        confirmLabel: "Revoke token",
                        onConfirm: async () => {
                          await cf(`/accounts/${account}/tokens/${t.id}`, { method: "DELETE" });
                          await qc.invalidateQueries({ queryKey: [account, "tokens"] });
                        },
                        success: { title: "Token revoked", description: t.name },
                      })
                    }
                  >
                    Revoke
                  </Button>
                </SettingRow>
              ))
            )
          }
        </Skeleton>
      )}
      <FormDialog
        open={open}
        onOpenChange={change}
        size="lg"
        icon={KeyIcon}
        title={created ? "Token created" : "Create API token"}
        description={created ? "Copy it now. Cloudflare won't show it again." : "Scoped to this account only."}
        submitLabel={created ? "Done" : "Create token"}
        canSubmit={!!created || (!!name.trim() && chosen.length > 0)}
        onSubmit={async () => {
          if (created) return;
          const expires_on = expires === "never" ? undefined : new Date(Date.now() + Number(expires) * 864e5).toISOString().replace(/\.\d+Z$/, "Z");
          const res = await cf<{ value: string }>(`/accounts/${account}/tokens`, {
            method: "POST",
            body: {
              name: name.trim(),
              ...(expires_on ? { expires_on } : {}),
              policies: [{ effect: "allow", resources: { [`com.cloudflare.api.account.${account}`]: "*" }, permission_groups: chosen.map((id) => ({ id })) }],
            },
          });
          setCreated(res.value);
          await qc.invalidateQueries({ queryKey: [account, "tokens"] });
          toast.add({ title: "Token created", description: name, variant: "success" });
          return false;
        }}
      >
        {created ? (
          <div className="flex flex-col gap-3">
            <CopyField label={name} value={created} masked />
            <p className="rounded-lg bg-kumo-warning/10 px-3 py-2.5 text-[13px] text-kumo-default ring-1 ring-kumo-warning/30">Store it in your CI secrets as <span className="font-mono">CLOUDFLARE_API_TOKEN</span>, with <span className="font-mono">CLOUDFLARE_ACCOUNT_ID={account}</span>.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <Input autoFocus label="Name" placeholder="GitHub Actions" value={name} onChange={(e) => setName(e.target.value)} />
            <OptionCards label="Permissions" value={preset} onChange={setPreset} columns={2} options={Object.entries(presets).map(([value, p]) => ({ value, title: p.title, description: p.description }))} />
            {missing.length > 0 && <p className="text-xs text-kumo-subtle">Not available on this account: {missing.join(", ")}.</p>}
            {preset === "custom" && (
              <div className="overflow-hidden rounded-lg ring-1 ring-kumo-hairline">
                <label className="flex h-10 items-center gap-2 border-b border-kumo-hairline px-3">
                  <MagnifyingGlassIcon className="text-kumo-subtle" />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search permission groups" aria-label="Search permission groups" className="h-full w-full bg-transparent text-[13px] outline-none placeholder:text-kumo-placeholder" />
                  {custom.length > 0 && <span className="shrink-0 text-xs text-kumo-subtle">{custom.length} selected</span>}
                </label>
                <Skeleton
                  id="settings:permission-groups"
                  data={groups.data}
                  sample={SAMPLE_GROUPS}
                  error={groups.error && <p className="px-3 py-4 text-[13px] text-kumo-danger">{(groups.error as Error).message}</p>}
                >
                  {(all) => (
                    <div className="max-h-56 divide-y divide-kumo-hairline overflow-y-auto">
                      {all.filter((g) => g.name.toLowerCase().includes(search.toLowerCase())).slice(0, 80).map((g) => (
                        <label key={g.id} className="flex min-h-10 cursor-pointer items-center gap-3 px-3 text-[13px] transition-colors hover:bg-kumo-tint">
                          <Checkbox checked={custom.includes(g.id)} onCheckedChange={(v) => setCustom((l) => (v ? [...l, g.id] : l.filter((x) => x !== g.id)))} aria-label={g.name} />
                          <span className="text-kumo-default">{g.name}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </Skeleton>
              </div>
            )}
            <Select className="w-full" label="Expiration" hideLabel={false} value={expires} onValueChange={(v) => setExpires(String(v))} items={{ "30": "30 days", "90": "90 days", "365": "1 year", never: "No expiration" }} />
          </div>
        )}
      </FormDialog>
    </Section>
  );
}

/* ── General ── */
function General({ account, name: initial }: { account: string; name: string }) {
  const toast = useKumoToastManager();
  const qc = useQueryClient();
  const [name, setName] = useState(initial);
  const [saving, setSaving] = useState(false);
  const dirty = name.trim() !== initial;
  return (
    <>
      <Section
        title="General"
        action={
          <Button
            size="sm"
            variant={dirty ? "primary" : "secondary"}
            disabled={!dirty || !name.trim() || saving}
            className="min-w-14 justify-center"
            onClick={async () => {
              setSaving(true);
              try {
                await cf(`/accounts/${account}`, { method: "PUT", body: { name: name.trim() } });
                await qc.invalidateQueries({ queryKey: ["accounts"] });
                toast.add({ title: "Account renamed", description: name.trim(), variant: "success" });
              } catch (e) {
                toast.add({ title: "Couldn't rename", description: (e as Error).message, variant: "error" });
              }
              setSaving(false);
            }}
          >
            <BusyLabel busy={saving}>Save</BusyLabel>
          </Button>
        }
      >
        <SettingRow label="Account name" description="Shown across Cloudflare and Stratus."><Input size="sm" aria-label="Account name" value={name} onChange={(e) => setName(e.target.value)} className="w-64" /></SettingRow>
        <SettingRow label="Account ID" description="Used by Wrangler and the API."><CopyField value={account} className="w-64" /></SettingRow>
      </Section>
      <Section title="Danger zone" danger>
        <SettingRow label="Delete account" description="Cloudflare only lets you delete an account from its own dashboard, after removing every zone and subscription.">
          <a href={`https://dash.cloudflare.com/${account}/configurations`} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary-destructive" icon={ArrowSquareOutIcon}>Open in Cloudflare</Button></a>
        </SettingRow>
      </Section>
    </>
  );
}
