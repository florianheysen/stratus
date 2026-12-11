import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Badge, Button, DropdownMenu, Input, Loader, Select, Switch, useKumoToastManager } from "@cloudflare/kumo";
import { Skeleton } from "skullet/react";
import { ArrowSquareOutIcon, DotsThreeIcon, GlobeIcon, PlusIcon, ShieldCheckIcon, TrashIcon } from "@phosphor-icons/react";
import { cf } from "../lib/cf";
import { addWafRule, useAccountId, useWafRules, useZones, type WafRule, type Zone } from "../lib/data";
import { SAMPLE_WAF, SAMPLE_ZONES } from "../lib/samples";
import { FormDialog, OptionCards, useConfirm } from "../components/dialogs";
import { ErrorState, Page, PageTitle, Section, SettingRow } from "../components/ui";

const fields = { path: "URI path", country: "Country", ip: "IP address", ua: "User agent", host: "Hostname" } as const;
type Field = keyof typeof fields;
const fieldExpr: Record<Field, string> = { path: "http.request.uri.path", country: "ip.src.country", ip: "ip.src", ua: "http.user_agent", host: "http.host" };
const actionLabels: Record<string, string> = { block: "Block", managed_challenge: "Managed challenge", js_challenge: "JS challenge", challenge: "Interactive challenge", log: "Log", skip: "Skip" };

function buildExpr(field: Field, op: string, value: string) {
  const f = fieldExpr[field];
  const v = value.trim() || "…";
  if (field === "ip") return op === "ne" ? `(not ip.src in {${v}})` : `(ip.src in {${v}})`;
  if (op === "contains") return `(${f} contains "${v}")`;
  return `(${f} ${op} "${v}")`;
}

export function FirewallPage() {
  const acc = useAccountId();
  const zones = useZones();
  const [zoneId, setZoneId] = useState("");
  useEffect(() => { if (!zoneId && zones.data?.[0]) setZoneId(zones.data[0].id); }, [zones.data, zoneId]);
  const zone = zones.data?.find((z) => z.id === zoneId);

  return (
    <Page>
      <PageTitle
        title="Firewall"
        docs="https://developers.cloudflare.com/waf/custom-rules/"
        description="WAF custom rules, per domain. They run before your Workers on every request."
        actions={
          zones.error || zones.data?.length === 0 ? undefined : (
            <Skeleton loading={!zones.data}>
              <Select className="w-56" aria-label="Domain" value={zoneId} onValueChange={(v) => setZoneId(String(v))} items={Object.fromEntries((zones.data ?? SAMPLE_ZONES).map((z) => [z.id, z.name]))} />
            </Skeleton>
          )
        }
      />
      {zones.error ? (
        <ErrorState error={zones.error} onRetry={() => zones.refetch()} />
      ) : zones.data?.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl px-6 py-14 text-center ring-1 ring-kumo-hairline ring-dashed">
          <GlobeIcon size={28} className="text-kumo-subtle" />
          <div className="text-[14px] font-medium text-kumo-strong">No domain on this account</div>
          <p className="max-w-md text-[13px] text-kumo-subtle">Firewall rules apply to a domain. Add one to Cloudflare to protect it. workers.dev URLs get DDoS protection only.</p>
          <a href={`https://dash.cloudflare.com/${acc}/add-site`} target="_blank" rel="noreferrer"><Button icon={ArrowSquareOutIcon}>Add a domain</Button></a>
        </div>
      ) : (
        // Rendered before the zones arrive too: its skeletons stand in until a zone is picked.
        <ZoneRules key={zone?.id} zone={zone} account={acc} />
      )}
    </Page>
  );
}

function ZoneRules({ zone, account }: { zone?: Zone; account: string }) {
  const zoneId = zone?.id ?? "";
  const zoneName = zone?.name ?? SAMPLE_ZONES[0].name;
  const plan = zone?.plan?.name;
  const toast = useKumoToastManager();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const q = useWafRules(zone?.id);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [field, setField] = useState<Field>("path");
  const [op, setOp] = useState("contains");
  const [value, setValue] = useState("");
  const [action, setAction] = useState("block");
  const [busy, setBusy] = useState<string | null>(null);
  const rules = q.data?.rules ?? [];
  const limit = /enterprise/i.test(plan ?? "") ? 1000 : /business/i.test(plan ?? "") ? 100 : /pro/i.test(plan ?? "") ? 20 : 5;
  const expr = buildExpr(field, op, value);
  const refresh = () => qc.invalidateQueries({ queryKey: ["waf", zoneId] });
  const rulePath = (r: WafRule) => `/zones/${zoneId}/rulesets/${q.data!.rulesetId}/rules/${r.id}`;

  const toggle = async (r: WafRule, enabled: boolean) => {
    setBusy(r.id);
    try {
      await cf(rulePath(r), { method: "PATCH", body: { action: r.action, expression: r.expression, description: r.description, enabled } });
      await refresh();
      toast.add({ title: `${r.description || "Rule"} ${enabled ? "enabled" : "paused"}`, variant: enabled ? "success" : "info" });
    } catch (e) {
      toast.add({ title: "Couldn't update the rule", description: (e as Error).message, variant: "error" });
    }
    setBusy(null);
  };

  return (
    <div className="flex flex-col gap-10">
      <Section title="Managed protections">
        <SettingRow label={<span className="flex items-center gap-2">DDoS mitigation <Badge variant="success">Always on</Badge></span>} description="Network and HTTP DDoS attacks are mitigated automatically on every plan." />
        <SettingRow label="Bots, managed rules and rate limiting" description={<Skeleton loading={!zone}>Configure them for {zoneName} in Cloudflare Security.</Skeleton>}>
          <a href={`https://dash.cloudflare.com/${account}/${zoneName}/security`} target="_blank" rel="noreferrer"><Button size="sm" icon={ArrowSquareOutIcon}>Open Security</Button></a>
        </SettingRow>
      </Section>
      <Section
        title="Custom rules"
        toolbar={!q.error && <Skeleton loading={!q.data}><span className="text-[13px] text-kumo-subtle tabular-nums">{q.data ? rules.length : SAMPLE_WAF.length} of {limit} used</span></Skeleton>}
        action={<Button size="sm" variant="primary" icon={PlusIcon} disabled={!q.data || rules.length >= limit} onClick={() => { setName(""); setValue(""); setOpen(true); }}>Create rule</Button>}
      >
        {q.error ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} className="rounded-none ring-0" />
        ) : (
          <Skeleton id="firewall:rules" data={q.data?.rules} sample={SAMPLE_WAF}>
            {(list) =>
              list.length === 0 ? (
                <div className="px-5 py-10 text-center text-[13px] text-kumo-subtle">No custom rules on {zoneName} yet.</div>
              ) : (
                list.map((r) => (
                  <SettingRow
                    key={r.id}
                    label={<span className="flex items-center gap-2">{r.description || "Untitled rule"} <Badge variant="outline">{actionLabels[r.action] ?? r.action}</Badge> {!r.enabled && <Badge variant="neutral">Paused</Badge>}</span>}
                    description={<span className="font-mono text-xs break-all">{r.expression}</span>}
                  >
                    <span className="relative flex items-center">
                      {busy === r.id && <span className="absolute right-full mr-2 flex"><Loader size="sm" /></span>}
                      <Switch aria-label={r.description || r.id} checked={r.enabled} disabled={busy === r.id} onCheckedChange={(v: boolean) => toggle(r, v)} />
                    </span>
                    <DropdownMenu>
                      <DropdownMenu.Trigger render={<Button size="sm" variant="ghost" shape="square" icon={DotsThreeIcon} aria-label={`${r.description || "Rule"} actions`} />} />
                      <DropdownMenu.Content>
                        <DropdownMenu.Item
                          variant="danger"
                          icon={TrashIcon}
                          onClick={() =>
                            confirm({
                              title: `Delete rule “${r.description || r.id}”?`,
                              description: "Matching traffic will be allowed again.",
                              danger: true,
                              confirmLabel: "Delete rule",
                              onConfirm: async () => {
                                await cf(rulePath(r), { method: "DELETE" });
                                await refresh();
                              },
                              success: { title: "Rule deleted", description: r.description },
                            })
                          }
                        >
                          Delete rule
                        </DropdownMenu.Item>
                      </DropdownMenu.Content>
                    </DropdownMenu>
                  </SettingRow>
                ))
              )
            }
          </Skeleton>
        )}
      </Section>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        size="lg"
        icon={ShieldCheckIcon}
        title="Create rule"
        description={`Applies to every request to ${zoneName}, before your Workers run.`}
        submitLabel="Deploy rule"
        canSubmit={!!name.trim() && !!value.trim()}
        onSubmit={async () => {
          await addWafRule(zoneId, q.data?.rulesetId, { description: name.trim(), expression: expr, action, enabled: true });
          await refresh();
          toast.add({ title: "Rule deployed", description: `${name} is live worldwide.`, variant: "success" });
        }}
      >
        <div className="flex flex-col gap-4">
          <Input autoFocus label="Rule name" placeholder="Block bad bots" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-[1fr_130px_1fr]">
            <Select className="w-full" label="Field" hideLabel={false} value={field} onValueChange={(v) => { setField(v as Field); setOp(v === "ip" ? "eq" : "contains"); }} items={fields} />
            <Select className="w-full" label="Operator" hideLabel={false} value={op} onValueChange={(v) => setOp(String(v))} items={field === "ip" ? { eq: "is in", ne: "is not in" } : { contains: "contains", eq: "equals", ne: "is not" }} />
            <Input label="Value" placeholder={field === "country" ? "CN" : field === "ip" ? "203.0.113.0/24" : field === "host" ? `api.${zoneName}` : "/admin"} value={value} onChange={(e) => setValue(e.target.value)} className="font-mono" />
          </div>
          <OptionCards
            label="Then"
            value={action}
            onChange={setAction}
            columns={3}
            options={[
              { value: "block", title: "Block", description: "Return 403" },
              { value: "managed_challenge", title: "Challenge", description: "Managed challenge" },
              { value: "js_challenge", title: "JS challenge", description: "Browser check" },
            ]}
          />
          <div className="rounded-lg bg-kumo-recessed px-3 py-2.5 font-mono text-xs break-all text-kumo-default ring-1 ring-kumo-hairline">{expr}</div>
        </div>
      </FormDialog>
    </div>
  );
}
