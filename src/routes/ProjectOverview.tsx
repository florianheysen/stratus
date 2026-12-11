import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { Badge, Button } from "@cloudflare/kumo";
import {
  ArrowClockwiseIcon,
  ArrowUUpLeftIcon,
  CaretRightIcon,
  CopyIcon,
  DatabaseIcon,
  GitForkIcon,
  TerminalWindowIcon,
  TreeStructureIcon,
} from "@phosphor-icons/react";
import { Skeleton } from "skullet/react";
import { compact } from "../lib/cf";
import { useAccountId, useAnalytics, useDeployments, useDomains, useProject, useScriptSettings, type Binding } from "../lib/data";
import { SAMPLE_ANALYTICS, SAMPLE_DEPLOYMENTS, SAMPLE_DOMAINS, SAMPLE_PROJECT, SAMPLE_SETTINGS } from "../lib/samples";
import { useActions } from "../components/actions";
import { Avatar, ErrorState, ExternalLink, KeyValue, Metric, Page, Panel, StatusDot, WithRail } from "../components/ui";

/** Bindings worth showing on the overview: resources, not variables. */
const resources = (bindings: Binding[] = []) => bindings.filter((b) => !["plain_text", "secret_text", "json"].includes(b.type));

export function ProjectOverview() {
  const { team, project = "" } = useParams();
  const actions = useActions();
  const p = useProject(project).project;
  const depsQ = useDeployments(project);
  const domainsQ = useDomains();
  const projDomains = (domainsQ.data ?? []).filter((d) => d.project === project);
  const statsQ = useAnalytics(7, project);
  const settingsQ = useScriptSettings(project);
  const base = `/${team}/${project}`;
  const host = projDomains[0]?.name ?? p?.domain ?? SAMPLE_PROJECT.domain;

  return (
    <Page>
      <WithRail
        rail={
          <>
            <Panel title="Domains" to={`${base}/domains`}>
              <Skeleton
                id="project:overview:domains"
                data={p && !domainsQ.isLoading ? { p, domains: projDomains } : undefined}
                sample={{ p: SAMPLE_PROJECT, domains: SAMPLE_DOMAINS.slice(0, 1) }}
              >
                {({ p, domains }) => (
                  <div className="flex flex-col gap-3 px-4 py-3 text-[13px]">
                    <div>
                      <div className="flex items-center gap-2 text-kumo-default">
                        workers.dev
                        <Badge variant="success">Enabled</Badge>
                      </div>
                      <ExternalLink href={`https://${p.domain}`} className="mt-0.5 text-kumo-subtle">{p.domain}</ExternalLink>
                    </div>
                    <div>
                      <div className="text-kumo-default">Custom domains</div>
                      {domains.length ? (
                        <div className="mt-0.5 flex items-center justify-between text-kumo-subtle">
                          <ExternalLink href={`https://${domains[0].name}`}>{domains[0].name}</ExternalLink>
                          {domains.length > 1 && <span className="tabular-nums">+{domains.length - 1}</span>}
                        </div>
                      ) : (
                        <div className="mt-0.5 text-kumo-subtle">—</div>
                      )}
                    </div>
                  </div>
                )}
              </Skeleton>
            </Panel>
            <Panel title="Runtime">
              <Skeleton id="project:overview:runtime" data={p} sample={SAMPLE_PROJECT}>
                {(p) => (
                  <KeyValue
                    rows={[
                      ["Compatibility date", <span className="font-mono text-xs">{p.compatibilityDate ?? "—"}</span>],
                      ["Handlers", p.handlers.length ? p.handlers.join(", ") : "—"],
                      ["Static assets", p.hasAssets ? "Yes" : "No"],
                      ["Created", new Date(p.created).toLocaleDateString()],
                    ]}
                  />
                )}
              </Skeleton>
            </Panel>
            <Panel title="Next steps">
              <ul className="divide-y divide-kumo-hairline">
                {[
                  { icon: GitForkIcon, title: "Add a custom domain", text: "Serve this Worker on a hostname you own.", to: `${base}/domains` },
                  { icon: DatabaseIcon, title: "Store your data", text: "Bind D1, KV or R2 to persist data.", to: `${base}/storage` },
                  { icon: TerminalWindowIcon, title: "Watch live logs", text: "See requests and console output.", to: `${base}/logs` },
                ].map((s) => (
                  <li key={s.title}>
                    <Link to={s.to} className="group flex items-start gap-3 px-4 py-3 hover:bg-kumo-tint">
                      <s.icon size={16} className="mt-0.5 shrink-0 text-kumo-subtle" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-medium text-kumo-strong">{s.title}</div>
                        <div className="text-[13px] text-kumo-subtle">{s.text}</div>
                      </div>
                      <CaretRightIcon size={12} className="mt-1 text-kumo-inactive group-hover:text-kumo-default" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          </>
        }
      >
        <div className="flex flex-col gap-6">
          {/* Production deployment */}
          {!depsQ.error && (
            <Skeleton id="project:overview:production" data={depsQ.data} sample={SAMPLE_DEPLOYMENTS}>
              {(deps) => {
                const prod = deps.find((d) => d.current) ?? deps[0];
                return prod ? (
                  <Panel
                    title={<><span className="sm:hidden">Production</span><span className="hidden sm:inline">Production deployment</span></>}
                    actions={
                      <>
                        <Button size="xs" variant="ghost" icon={ArrowUUpLeftIcon} onClick={() => actions.open("rollback", { project })}>
                          <span className="hidden sm:inline">Instant Rollback</span><span className="sm:hidden">Rollback</span>
                        </Button>
                        <Button size="xs" icon={ArrowClockwiseIcon} onClick={() => actions.open("redeploy", { deployment: prod })}>
                          Redeploy
                        </Button>
                      </>
                    }
                  >
                    <div className="grid gap-5 p-4 md:grid-cols-[300px_1fr] md:gap-6">
                      <Link to={`${base}/deployments/${prod.id}`} className="group block overflow-hidden rounded-lg ring-1 ring-kumo-hairline">
                        <Preview name={project} version={depsQ.data ? prod.id : undefined} />
                      </Link>
                      <dl className="grid grid-cols-2 content-start gap-x-4 gap-y-4 text-[13px] sm:gap-x-6">
                        <Field label="Deployment" wide mobileOnly>
                          <Link className="flex items-center gap-1 text-kumo-strong hover:underline" to={`${base}/deployments/${prod.id}`}>
                            <span className="truncate font-mono text-xs">{prod.id.slice(0, 8)}{prod.number ? ` · v${prod.number}` : ""}</span>
                          </Link>
                        </Field>
                        <Field label="Status"><StatusDot state={prod.state} /></Field>
                        <Field label="Domains" wide mobileOnly>
                          <ExternalLink href={`https://${host}`}>{host}</ExternalLink>
                        </Field>
                        <Field label="Created">
                          <span className="flex items-center gap-1.5">{prod.created} by <Avatar name={prod.author} size={16} /> {prod.author}</span>
                        </Field>
                        <Field label="Source" wide><span className="text-kumo-default">{prod.source || "—"}</span> · <span className="text-kumo-subtle">{prod.commitMessage}</span>{prod.percentage !== 100 && prod.percentage != null ? <Badge variant="warning" className="ml-1.5">{prod.percentage}% of traffic</Badge> : null}</Field>
                      </dl>
                    </div>
                    <div className="flex items-center gap-2 border-t border-kumo-hairline px-4 py-2.5 text-[13px] text-kumo-subtle">
                      <TerminalWindowIcon /> To update Production, run <span className="rounded bg-kumo-recessed px-1 font-mono text-xs text-kumo-default ring-1 ring-kumo-hairline">npx wrangler deploy</span>
                    </div>
                  </Panel>
                ) : null;
              }}
            </Skeleton>
          )}

          {/* Metrics */}
          <Panel title="Metrics" pill="Last 7 days" to={`${base}/analytics`}>
            {statsQ.error ? (
              <ErrorState error={statsQ.error} onRetry={() => statsQ.refetch()} className="rounded-none ring-0" />
            ) : (
              <Skeleton id="project:overview:metrics" data={statsQ.data} sample={SAMPLE_ANALYTICS}>
                {(stats) => (
                  <div className="grid divide-y divide-kumo-hairline sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                    <Metric label="Requests" value={compact(stats.total.requests)} data={stats.series.map((d) => d.requests)} />
                    <Metric label="CPU time (p50)" value={`${(stats.cpuP50 / 1000).toFixed(1)} ms`} lowerIsBetter data={stats.series.map((d) => d.subrequests)} color="var(--color-kumo-info)" />
                    <Metric lowerIsBetter label="Errors" value={compact(stats.total.errors)} data={stats.series.map((d) => d.errors)} color="var(--color-kumo-danger)" />
                  </div>
                )}
              </Skeleton>
            )}
          </Panel>

          {/* Deployments, compact like Cloudflare */}
          <Panel title="Versions" to={`${base}/deployments`}>
            {depsQ.error ? (
              <ErrorState error={depsQ.error} onRetry={() => depsQ.refetch()} className="rounded-none ring-0" />
            ) : (
              <Skeleton id="project:overview:versions" data={depsQ.data} sample={SAMPLE_DEPLOYMENTS}>
                {(deps) =>
                  deps.length === 0 ? (
                    <p className="px-4 py-3 text-[13px] text-kumo-subtle">No versions yet.</p>
                  ) : (
                    <ul className="divide-y divide-kumo-hairline">
                      {deps.slice(0, 6).map((d) => (
                        <li key={d.id}>
                          <Link to={`${base}/deployments/${d.id}`} className="flex items-start gap-3 px-4 py-3 active:bg-kumo-tint md:hidden">
                            <span className="mt-1.5"><StatusDot state={d.state} label={false} /></span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[14px] text-kumo-strong">{d.commitMessage}</span>
                              <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-kumo-subtle">
                                <span className="font-mono text-xs">{d.id.slice(0, 8)}</span> · {d.current ? "Live" : d.environment}
                              </span>
                            </span>
                            <span className="shrink-0 text-[13px] text-kumo-subtle">{d.created}</span>
                          </Link>
                          <Link to={`${base}/deployments/${d.id}`} className="hidden grid-cols-[90px_minmax(0,1fr)_100px_110px_120px_70px] items-center gap-3 px-4 py-2.5 text-[13px] hover:bg-kumo-tint md:grid">
                            <span className="flex items-center gap-1.5 font-mono text-xs text-kumo-default">
                              {d.id.slice(0, 8)} <CopyIcon size={12} className="text-kumo-inactive" />
                            </span>
                            <span className="truncate text-kumo-subtle">{d.commitMessage}</span>
                            <StatusDot state={d.state} />
                            <span>
                              <span className="rounded-md px-1.5 py-0.5 text-xs ring-1 ring-kumo-hairline">{d.current ? (d.percentage === 100 ? "Live" : `Live ${d.percentage}%`) : d.environment}</span>
                            </span>
                            <span className="flex items-center gap-1.5 truncate text-kumo-subtle"><Avatar name={d.author} size={16} /> {d.author}</span>
                            <span className="text-right text-kumo-subtle">{d.created}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )
                }
              </Skeleton>
            )}
          </Panel>

          {/* Bindings — the Cloudflare-native superpower */}
          <Panel
            title="Bindings"
            pill={<Skeleton loading={settingsQ.isLoading} className="inline-block tabular-nums">{settingsQ.data ? resources(settingsQ.data.bindings).length : 3}</Skeleton>}
            to={`${base}/storage`}
          >
            {settingsQ.error ? (
              <ErrorState error={settingsQ.error} onRetry={() => settingsQ.refetch()} className="rounded-none ring-0" />
            ) : (
              <Skeleton id="project:overview:bindings" data={settingsQ.data} sample={SAMPLE_SETTINGS}>
                {(s) => {
                  const bindings = resources(s.bindings);
                  return bindings.length === 0 ? (
                    <p className="px-4 py-3 text-[13px] text-kumo-subtle">No bindings yet. Bind a D1 database, KV namespace or R2 bucket from Storage.</p>
                  ) : (
                    <div className="grid gap-3 p-4 sm:grid-cols-3">
                      {bindings.map((b) => ({ name: b.name, type: b.type.replace(/_/g, " "), res: String(b.bucket_name ?? b.namespace_id ?? b.id ?? b.database_id ?? b.service ?? b.class_name ?? "") })).map((b) => (
                        <div key={b.name} className="flex items-center gap-3 rounded-lg px-3 py-2.5 ring-1 ring-kumo-hairline">
                          <TreeStructureIcon className="text-kumo-subtle" />
                          <div className="min-w-0">
                            <div className="font-mono text-xs text-kumo-strong">{b.name}</div>
                            <div className="truncate text-xs text-kumo-subtle">{b.type}{b.res ? ` · ${b.res}` : ""}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                }}
              </Skeleton>
            )}
          </Panel>
        </div>
      </WithRail>
    </Page>
  );
}

function Field({ label, children, wide, mobileOnly }: { label: string; children: React.ReactNode; wide?: boolean; mobileOnly?: boolean }) {
  return (
    <div className={wide ? (mobileOnly ? "col-span-2 min-w-0 sm:col-span-1" : "col-span-2 min-w-0") : "min-w-0"}>
      <dt className="mb-1 text-xs text-kumo-subtle">{label}</dt>
      <dd className="min-w-0 truncate">{children}</dd>
    </div>
  );
}

/**
 * Screenshot of the deployed site, captured by the Worker (Browser Run) and cached per version.
 * The placeholder below stays until the image has loaded, and remains if the site has no public URL.
 */
export function Preview({ name, version, target = "production" }: { name: string; version?: string; target?: "production" | "version" }) {
  const acc = useAccountId();
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const src = acc && version ? `/api/screenshot?${new URLSearchParams({ acc, name, v: version, target })}` : undefined;
  useEffect(() => setState("loading"), [src]);
  return (
    <div className="relative aspect-[16/10] overflow-hidden bg-kumo-recessed transition group-hover:brightness-[0.98]">
      {state !== "ready" && <Placeholder name={name} loading={!!src && state === "loading"} />}
      {src && state !== "failed" && (
        <img
          key={src}
          src={src}
          alt={`Screenshot of ${name}`}
          decoding="async"
          onLoad={() => setState("ready")}
          onError={() => setState("failed")}
          className={`absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-300 ${state === "ready" ? "opacity-100" : "opacity-0"}`}
        />
      )}
    </div>
  );
}

/** Stand-in for the screenshot: a sketch of a site. */
function Placeholder({ name, loading }: { name: string; loading: boolean }) {
  return (
    <div className={`absolute inset-0 bg-gradient-to-br from-kumo-recessed to-kumo-elevated p-3 ${loading ? "animate-pulse" : ""}`}>
      <div className="flex h-full flex-col gap-2 rounded-md bg-kumo-base p-3 shadow-sm ring-1 ring-kumo-hairline">
        <div className="flex items-center justify-between">
          <span className="h-2 w-10 rounded bg-kumo-fill" />
          <span className="flex gap-1.5"><span className="h-1.5 w-6 rounded bg-kumo-fill" /><span className="h-1.5 w-6 rounded bg-kumo-fill" /><span className="h-1.5 w-6 rounded bg-kumo-fill" /></span>
        </div>
        <div className="mt-3 text-base font-semibold tracking-tight text-kumo-strong">{name}</div>
        <div className="h-1.5 w-3/4 rounded bg-kumo-fill" />
        <div className="h-1.5 w-2/3 rounded bg-kumo-fill" />
        <div className="mt-auto flex gap-2"><span className="h-5 w-16 rounded bg-[#f6821f]" /><span className="h-5 w-16 rounded ring-1 ring-kumo-line" /></div>
      </div>
    </div>
  );
}
