import { useState } from "react";
import { useParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, DropdownMenu, LayerCard, Select, useKumoToastManager } from "@cloudflare/kumo";
import { Skeleton } from "skullet/react";
import { ArrowClockwiseIcon, ArrowSquareOutIcon, DotsThreeIcon, GlobeIcon, ListDashesIcon, LockSimpleIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { cf } from "../lib/cf";
import { attachDomain, useAccountId, useDomains, useProjects, useZones, type Domain } from "../lib/data";
import { SAMPLE_DOMAINS } from "../lib/samples";
import { ErrorState, Page, PageTitle, ProjectIcon, Toolbar } from "../components/ui";
import { useActions } from "../components/actions";
import { ConsequenceList, CopyField, FormDialog, Modal, useConfirm } from "../components/dialogs";

export function DomainsPage() {
  const { project } = useParams();
  const acc = useAccountId();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const domainsQ = useDomains();
  const zonesQ = useZones();
  const [editing, setEditing] = useState<Domain | null>(null);
  const [dns, setDns] = useState<Domain | null>(null);
  const actions = useActions();
  const confirm = useConfirm();
  const toast = useKumoToastManager();
  // Sample rows belong to this project so the filter keeps them.
  const sample = project ? SAMPLE_DOMAINS.map((d) => ({ ...d, project })) : SAMPLE_DOMAINS;
  const visible = (list: Domain[]) => list.filter((d) => (!project || d.project === project) && d.name.includes(q.toLowerCase()));
  const cols = project ? "md:grid-cols-[minmax(0,1.6fr)_200px_160px_36px]" : "md:grid-cols-[minmax(0,1.6fr)_200px_minmax(0,1fr)_160px_36px]";

  return (
    <Page>
      <PageTitle
        title="Domains"
        docs="https://developers.cloudflare.com/workers/configuration/routing/custom-domains/"
        description="Serve your Workers on hostnames of your Cloudflare zones. DNS and SSL certificates are managed for you."
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={() => actions.open("addDomain", { project })}>
            Add domain
          </Button>
        }
      />

      <Toolbar value={q} onChange={setQ} placeholder="Search domains">
        <button className="max-w-11 justify-center px-3 text-kumo-subtle hover:bg-kumo-tint hover:text-kumo-default disabled:opacity-60" aria-label="Refresh" disabled={domainsQ.isFetching} onClick={() => domainsQ.refetch()}>
          <ArrowClockwiseIcon className={domainsQ.isFetching ? "animate-spin" : undefined} />
        </button>
      </Toolbar>

      {domainsQ.error ? (
        <ErrorState error={domainsQ.error} onRetry={() => domainsQ.refetch()} />
      ) : (
        <LayerCard className="overflow-hidden">
          <LayerCard.Secondary className={`hidden items-center gap-3 md:grid text-xs font-medium text-kumo-subtle ${cols}`}>
            <span>Domain</span>
            <span>Status</span>
            {!project && <span>Project</span>}
            <span>Zone</span>
            <span />
          </LayerCard.Secondary>
          <LayerCard.Primary className="p-0">
            <Skeleton id={project ? "project:domains:list" : "domains:list"} data={domainsQ.data} sample={sample}>
              {(all) => {
                const rows = visible(all);
                return rows.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 px-6 py-12 text-center text-[13px] text-kumo-subtle">
                    <GlobeIcon size={28} className="text-kumo-inactive" />
                    {q ? "No domains match your search." : zonesQ.data?.length === 0 ? "Add a domain to Cloudflare first, then attach it to a Worker here." : "No custom domains yet. Your Workers are reachable on workers.dev."}
                  </div>
                ) : (
                  <ul className="divide-y divide-kumo-hairline">
                    {rows.map((d) => (
                      <li key={d.id} className={`grid grid-cols-[minmax(0,1fr)_36px] items-center gap-x-3 gap-y-1.5 py-3.5 pr-2 pl-4 text-[13px] md:gap-y-0 md:py-3 md:pr-4 ${cols}`}>
                        <div className="min-w-0">
                          <a href={`https://${d.name}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 font-medium text-kumo-strong hover:underline">
                            <ProjectIcon name={d.project} size={16} fallback="globe" /> <span className="truncate">{d.name}</span>
                            <LockSimpleIcon size={12} className="text-kumo-success" aria-label="SSL managed by Cloudflare" />
                          </a>
                        </div>
                        <span className="col-start-1 row-start-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 md:col-auto md:row-auto">
                          <Badge variant="success" appearance="dot">Active</Badge>
                          <span className="text-xs text-kumo-subtle md:hidden">{!project && `${d.project} · `}{d.zoneName}</span>
                        </span>
                        {!project && <span className="hidden truncate text-kumo-default md:block">{d.project}</span>}
                        <span className="hidden truncate text-kumo-subtle md:block">{d.zoneName}</span>
                        <DropdownMenu>
                          <DropdownMenu.Trigger render={<Button size="sm" variant="ghost" shape="square" icon={DotsThreeIcon} aria-label={`${d.name} actions`} className="col-start-2 row-span-2 row-start-1 self-center md:col-auto md:row-auto" />} />
                          <DropdownMenu.Content>
                            <DropdownMenu.LinkItem href={`https://${d.name}`} target="_blank"><ArrowSquareOutIcon /> Visit</DropdownMenu.LinkItem>
                            <DropdownMenu.Item icon={PencilSimpleIcon} onClick={() => setEditing(d)}>Change project</DropdownMenu.Item>
                            <DropdownMenu.Item icon={ListDashesIcon} onClick={() => setDns(d)}>View DNS records</DropdownMenu.Item>
                            <DropdownMenu.Separator />
                            <DropdownMenu.Item
                              variant="danger"
                              icon={TrashIcon}
                              onClick={() =>
                                confirm({
                                  title: `Remove ${d.name}?`,
                                  description: `It will stop serving ${d.project}. You can add it again later.`,
                                  danger: true,
                                  confirmLabel: "Remove domain",
                                  body: <ConsequenceList items={["Cloudflare deletes the DNS record it created", "Visitors get an error until you point it elsewhere"]} />,
                                  onConfirm: async () => {
                                    await cf(`/accounts/${acc}/workers/domains/${d.id}`, { method: "DELETE" });
                                    await qc.invalidateQueries({ queryKey: [acc, "domains"] });
                                  },
                                  success: { title: "Domain removed", description: d.name },
                                })
                              }
                            >
                              Remove
                            </DropdownMenu.Item>
                          </DropdownMenu.Content>
                        </DropdownMenu>
                      </li>
                    ))}
                  </ul>
                );
              }}
            </Skeleton>
          </LayerCard.Primary>
        </LayerCard>
      )}

      {editing && <EditDomainDialog domain={editing} onClose={() => setEditing(null)} onSaved={() => toast.add({ title: "Domain updated", variant: "success" })} />}
      {dns && <DnsDialog domain={dns} onClose={() => setDns(null)} />}
    </Page>
  );
}

function EditDomainDialog({ domain, onClose, onSaved }: { domain: Domain; onClose: () => void; onSaved: () => void }) {
  const acc = useAccountId();
  const qc = useQueryClient();
  const projects = useProjects().data ?? [];
  const zones = useZones().data ?? [];
  const [open, setOpen] = useState(true);
  const [proj, setProj] = useState(domain.project);
  const close = (o: boolean) => { setOpen(o); if (!o) setTimeout(onClose, 200); };
  return (
    <FormDialog
      open={open}
      onOpenChange={close}
      icon={GlobeIcon}
      title={`Edit ${domain.name}`}
      description="Pick the Worker this hostname serves. The switch is instant."
      submitLabel="Save"
      canSubmit={proj !== domain.project}
      onSubmit={async () => {
        await attachDomain(acc, domain.name, proj, zones.length ? zones : [{ id: domain.zoneId, name: domain.zoneName, status: "active" }]);
        await qc.invalidateQueries({ queryKey: [acc, "domains"] });
        onSaved();
      }}
    >
      <Select className="w-full" label="Project" hideLabel={false} value={proj} onValueChange={(v) => setProj(String(v))} items={Object.fromEntries(projects.map((p) => [p.name, p.name]))} />
    </FormDialog>
  );
}

type DnsRecord = { id: string; type: string; name: string; content: string; proxied?: boolean; ttl: number };
const SAMPLE_DNS: DnsRecord[] = [{ id: "r", type: "AAAA", name: "app.example.com", content: "100::", proxied: true, ttl: 1 }];

function DnsDialog({ domain, onClose }: { domain: Domain; onClose: () => void }) {
  const [open, setOpen] = useState(true);
  const records = useQuery({
    queryKey: ["dns", domain.zoneId, domain.name],
    queryFn: () => cf<DnsRecord[]>(`/zones/${domain.zoneId}/dns_records`, { query: { name: domain.name } }),
  });
  const close = (o: boolean) => { setOpen(o); if (!o) setTimeout(onClose, 200); };
  return (
    <Modal
      open={open}
      onOpenChange={close}
      size="lg"
      icon={ListDashesIcon}
      title={`DNS records for ${domain.name}`}
      description={<>Managed by Cloudflare in the zone <span className="font-mono">{domain.zoneName}</span>.</>}
      footer={
        <>
          <a href={`https://dash.cloudflare.com/?to=/:account/${domain.zoneName}/dns/records`} target="_blank" rel="noreferrer" className="mr-auto inline-flex items-center gap-1 text-[13px] text-kumo-link hover:underline">Open DNS settings <ArrowSquareOutIcon size={12} /></a>
          <Button variant="primary" onClick={() => close(false)}>Done</Button>
        </>
      }
    >
      {records.error ? (
        <ErrorState error={records.error} />
      ) : (
        <Skeleton id="domains:dns" data={records.data} sample={SAMPLE_DNS}>
          {(list) =>
            list.length === 0 ? (
              <p className="text-[13px] text-kumo-subtle">No DNS record is visible for this hostname. Workers custom domains use a hidden record, so this is expected.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {list.map((r) => (
                  <div key={r.id} className="rounded-lg p-3 ring-1 ring-kumo-hairline">
                    <div className="mb-2 flex items-center gap-2 text-xs">
                      <span className="rounded bg-kumo-recessed px-1.5 py-0.5 font-mono font-medium text-kumo-strong ring-1 ring-kumo-hairline">{r.type}</span>
                      <span className="truncate font-mono text-kumo-default">{r.name}</span>
                      <span className="ml-auto shrink-0 text-kumo-subtle tabular-nums">{r.proxied ? "Proxied" : "DNS only"} · TTL {r.ttl === 1 ? "Auto" : r.ttl}</span>
                    </div>
                    <CopyField value={r.content} />
                  </div>
                ))}
              </div>
            )
          }
        </Skeleton>
      )}
    </Modal>
  );
}
