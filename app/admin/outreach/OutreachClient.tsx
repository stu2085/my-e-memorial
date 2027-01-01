"use client";
import { groups, type Partner } from "../../../lib/partners";
import { useEffect, useState, useRef, type FormEvent } from "react";
import { supabase } from "../../lib/supabase";
import {
  routineDraft,
  researchStatus,
  researchStatusOptions,
  manualContactReview,
  researchNeedsReview,
  competitorDomainStatuses,
  competitorDomainStatus,
  manualFacebookStatus,
  locationReviewStatus,
  accessRestrictedStatus,
  manualBacklinkStatuses,
  filterCompetitorDomains,
  type CompetitorDomain,
  type CompetitorDomainSort,
  withResearchUnsubscribeStatuses,
  letterReviewStatus,
  historicalContactEditable,
  researchAllocation,
  outreachProgress,
  categories,
  states,
  url,
  suppressed,
  followup,
  type Data,
  type Row,
} from "./model";
import ProgramHealth from "./ProgramHealth";
import "./outreach.css";

const tabs = [
  "Letters",
  "Research",
  "Competitor Domains",
  "Activity",
  "Test Email",
  "No response",
  "Followed up",
  "Active backlinks",
  "Backlinks",
  "Partners",
  "Performance",
  "Opt-outs",
  "Settings",
];
const label = (v?: string) =>
  v === manualFacebookStatus ? "Requires Manual Facebook Approval" :
  v === locationReviewStatus ? "US Location Unconfirmed" :
  v === accessRestrictedStatus || v === "permission_hold" ? "Access Restricted - Manual needed" :
  (v || "Unknown").replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
const date = (v?: string) =>
  v
    ? new Date(v).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "—";
const form = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget));
};
type Save = (
  action: string,
  values: Record<string, unknown>,
  message: string,
  after?: string,
) => Promise<void>;
function External({ href, children }: { href?: string; children: string }) {
  return url(href) ? (
    <a target="_blank" rel="noopener noreferrer" href={url(href)}>
      {children} ↗
    </a>
  ) : null;
}
function Status({ v }: { v: string }) {
  return (
    <span className="oaTag" data-state={v}>
      {label(v)}
    </span>
  );
}
function Picker({ d }: { d: Data }) {
  return (
    <label>
      Organization
      <select name="org" required defaultValue="">
        <option value="">Choose organization</option>
        {d.orgs.map((r) => (
          <option key={r.id} value={r.id}>
            {r.organization_name}
          </option>
        ))}
      </select>
    </label>
  );
}
function ready(r: Row) {
  return !!(
    ["candidate", "needs_review", "eligible", "declined"].includes(r.status) &&
    r.contact_verified_at &&
    r.contact_email &&
    r.contact_source_url &&
    r.draft_body &&
    r.draft_subject &&
    !/\[[^\]]+\]/.test(r.draft_body + r.draft_subject) &&
    r.review_state === "draft"
  );
}
async function request(action: string, values: Record<string, unknown> = {}) {
  const { data } = await supabase.auth.getSession();
  if (!data.session)
    throw Error("Sign in with your administrator account to open outreach.");
  const res = await fetch("/api/admin/outreach", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + data.session.access_token,
    },
    body: JSON.stringify({ ...values, action }),
    cache: "no-store",
    signal: action === "programHealth" ? AbortSignal.timeout(15000) : action === "competitorDomains" ? AbortSignal.timeout(30000) : undefined,
  });
  const json = await res.json();
  if (!res.ok) throw Error(json.error || "Request failed.");
  return json;
}
const loadProgramHealth = () => request("programHealth");

type Edit = { r?: Row; candidate?: boolean; researchDetails?: boolean; backlinkSource?: CompetitorDomain };
function HistoricalContactEditor({ r, close, save }: {
  r: Row;
  close: () => void;
  save: Save;
}) {
  const [verified, verify] = useState(!!r.contact_verified_at);
  return (
    <section className="oaCard">
      <div className="oaLine">
        <h2>{r.organization_name}</h2>
        <button onClick={close}>Back to list</button>
      </div>
      <Status v="previously_contacted" />
      <p>This organization was contacted previously. Update its contact information only. Outreach history is retained; no new letter will be approved, queued or sent.</p>
      <form onSubmit={(e) => {
        const fields = form(e);
        void save("saveHistoricalContact", {
          ...fields, id: r.id, version: r.review_version, verified,
        }, "Contact information saved. Outreach history unchanged. No email sent.", "Letters");
      }}>
        <div className="oaFields">
          <label>State
            <select name="state" required defaultValue={r.state || ""}>
              <option value="">Select</option>
              {states.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label>City<input name="city" defaultValue={r.city || ""} /></label>
          <label>Website<input name="website" required type="url" defaultValue={r.website_url || ""} onChange={() => verify(false)} /></label>
          <label>Contact source page<input name="source" required type="url" placeholder="https://" defaultValue={r.contact_source_url || ""} onChange={() => verify(false)} /></label>
          <label>Business email<input name="email" required type="email" defaultValue={r.contact_email || ""} onChange={() => verify(false)} /></label>
          <label>Contact or team<input name="contact" defaultValue={r.contact_name || ""} placeholder="Team" onChange={() => verify(false)} /></label>
        </div>
        <div className="oaLine">
          <External href={r.website_url}>Website</External>
          <External href={r.contact_source_url}>Contact source</External>
        </div>
        <label className="oaCheck">
          <input type="checkbox" checked={verified} onChange={(e) => verify(e.target.checked)} />{" "}
          I verified this business contact on the official website and confirmed it is appropriate for outreach.
        </label>
        <button className="primary">Save contact details</button>
      </form>
    </section>
  );
}
function linkedResearchOrganization(d: Data, r: Row) {
  const host = (v?: string) => {try {return new URL(v || "").hostname.toLowerCase().replace(/^www\\./,"");} catch {return "";}};
  const domain = host(r.website_url);
  const matches = d.orgs.filter(o=>domain && host(o.website_url)===domain);
  return matches.length===1 ? matches[0] : undefined;
}
function ResearchDetailsEditor({r, d, close, save, viewLetter}: {r: Row; d: Data; close: () => void; save: Save; viewLetter: (o: Row) => void}) {
  const details = r.manual_research || {};
  const linked = linkedResearchOrganization(d,r);
  return <section className="oaCard">
    <div className="oaLine"><h2>Edit research details — {r.organization_name}</h2><button onClick={close}>Back to list</button></div>
    <Status v={researchStatus(r)} />
    {linked && <button onClick={() => viewLetter(linked)}>View existing letter / contact history</button>}
    <p>Save corrections and manually found contacts for any research candidate. Original research, outreach history, opt-outs and approval status are retained. For an open candidate use Review to verify and prepare its letter afterwards.</p>
    <form onSubmit={(e) => {
      const fields = form(e);
      void save("saveResearchDetails", {...fields, id:r.id, version:r.candidate_updated_at},
        "Research details saved. Approval and sending status unchanged.", "Research");
    }}>
      <div className="oaFields">
        <label>Organization<input name="name" required defaultValue={details.name ?? r.organization_name} /></label>
        <label>Category<select name="category" defaultValue={details.category ?? r.organization_type}>{categories.map(x => <option value={x} key={x}>{label(x)}</option>)}</select></label>
        <label>State<select name="state" defaultValue={details.state ?? r.state ?? ""}><option value="">Select</option>{states.map(x => <option key={x}>{x}</option>)}</select></label>
        <label>City<input name="city" defaultValue={details.city ?? r.city ?? ""} /></label>
        <label>Official website<input type="url" name="website" defaultValue={details.website ?? r.website_url ?? ""} /></label>
        <label>Business email<input type="email" name="email" defaultValue={details.email ?? linked?.contact_email ?? ""} /></label>
        <label>Contact source page<input type="url" name="source" defaultValue={details.source ?? linked?.contact_source_url ?? ""} /></label>
        <label>Contact or team<input name="contact" defaultValue={details.contact ?? linked?.contact_name ?? ""} /></label>
        <label>Official Facebook link<input type="url" name="facebook" defaultValue={details.facebook ?? ""} /><External href={details.facebook}>Open saved Facebook page</External></label>
      </div>
      <label>Research notes<textarea name="notes" rows={3} defaultValue={details.notes ?? ""} /></label>
      <button className="primary">Save research details</button>
    </form>
  </section>;
}
function Editor({
  d,
  edit,
  save,
  close,
}: {
  d: Data;
  edit: Edit;
  save: Save;
  close: () => void;
}) {
  const { candidate } = edit;
  const original = edit.r;
  const manualAdd = !original && !candidate;
  const backlinkWebsite = edit.backlinkSource ? edit.backlinkSource.website_url || `https://${edit.backlinkSource.domain}/` : undefined;
  const backlinkFacebook = edit.backlinkSource?.contact_discovery?.facebook_url || undefined;
  const manual = candidate ? original?.manual_research : undefined;
  const r = original && manual ? {...original,
    organization_name: manual.name || original.organization_name,
    organization_type: manual.category || original.organization_type,
    state: manual.state || original.state, city: manual.city || original.city,
    website_url: manual.website || original.website_url,
    contact_email: manual.email || original.contact_email,
    contact_source_url: manual.source || manual.facebook || original.contact_source_url,
    contact_name: manual.contact || original.contact_name,
  } : original;
  const [category, cat] = useState(r?.organization_type || categories[0]);
  const [name, setName] = useState(r?.organization_name || "");
  const [contact, setContact] = useState(r?.contact_name || "");
  const [title, setTitle] = useState("");
  const template = d.templates.find(
    (t) => t.organization_type === category && t.email_type === "initial",
  );
  const personalize = (s = "") =>
    s
      .replaceAll("[Organization Name]", name || "[Organization Name]")
      .replaceAll("[Contact Name]", contact || "Team")
      .replaceAll(
        "[Verified Resource Page or Article Title]",
        title || "[Verified Resource Page or Article Title]",
      )
      .replaceAll("**", "");
  const [subjectOverride, setSubject] = useState<string | undefined>(
    r?.draft_subject ?? undefined,
  );
  const [bodyOverride, setBody] = useState<string | undefined>(
    r?.draft_body ?? undefined,
  );
  const subject = subjectOverride ?? personalize(template?.subject_template);
  const body = bodyOverride ?? personalize(template?.body_template);
  const [verified, verify] = useState(!!r?.contact_verified_at);
  const footer = [
    "Warm regards,",
    d.settings.sender_name,
    d.settings.business_name,
    d.settings.business_mailing_address,
    "",
    d.settings.unsubscribe_footer,
  ].join("\n");
  const blocked = r && suppressed(d, r);
  const locked =
    !!blocked ||
    !!(r && !candidate && (d.messages.some((m) => m.organization_id === r.id) ||
      !["candidate", "needs_review", "eligible", "declined"].includes(r.status)));
  return (
    <section className="oaCard">
      <div className="oaLine">
        <h2>{r?.organization_name || "Add prospect"}</h2>
        <button onClick={close}>Back to list</button>
      </div>
      <p>
        {locked
          ? "History retained. Contact edits are locked."
          : manualAdd
          ? "Verify the published business address. Adding a prospect automatically prepares and approves the current letter; no email is sent immediately."
          : "Saving creates an unapproved draft. Verify the public business address before approving."}
      </p>
      <form
        onSubmit={(e) => {
          const fields = form(e);
          if (manualAdd && (!verified || !d.settings.auto_approve)) return;
          void save(
            manualAdd ? "addManualProspect" : "save",
            {
              ...fields,
              verified,
              id: candidate ? undefined : r?.id,
              candidate: candidate ? r?.id : undefined,
              version: r?.review_version,
            },
            manualAdd ? "Prospect approved and queued. No email sent." : "Draft saved. No email sent.",
            edit.backlinkSource ? "Competitor Domains" : "Letters",
          );
        }}
      >
        <fieldset disabled={locked}>
          <div className="oaFields">
            <label>
              Organization
              <input
                name="name"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  verify(false);
                }}
              />
            </label>
            <label>
              Category
              <select
                name="category"
                value={category}
                onChange={(e) => cat(e.target.value)}
              >
                {categories.map((x) => (
                  <option key={x} value={x}>
                    {label(x)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              State
              <select name="state" required defaultValue={r?.state || ""}>
                <option value="">Select</option>
                {states.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              City
              <input name="city" defaultValue={r?.city || ""} />
            </label>
            <label>
              Website
              <input
                required
                type="url"
                name="website"
                placeholder="https://"
                defaultValue={r?.website_url || backlinkWebsite || ""}
                onChange={() => verify(false)}
              />
            </label>
            <label>
              Contact source page
              <input
                required
                type="url"
                name="source"
                placeholder="https://"
                defaultValue={r?.contact_source_url || backlinkFacebook || ""}
                onChange={() => verify(false)}
              />
            </label>
            <label>
              Business email
              <input
                required
                type="email"
                name="email"
                defaultValue={r?.contact_email || ""}
                onChange={() => verify(false)}
              />
            </label>
            <label>
              Contact or team
              <input
                name="contact"
                value={contact}
                placeholder="Team"
                onChange={(e) => {
                  setContact(e.target.value);
                  verify(false);
                }}
              />
            </label>
          </div>
          <div className="oaLine">
            <External href={r?.website_url || backlinkWebsite}>Website</External>
            <External href={r?.contact_source_url || backlinkFacebook}>Contact source</External>
            <External href={r?.resource_page_url}>Resources</External>
          </div>
          <label className="oaCheck">
            <input
              type="checkbox"
              checked={verified}
              required={manualAdd}
              onChange={(e) => verify(e.target.checked)}
            />{" "}
            I verified this published business contact on the official website or official organization social profile and
            confirmed it is appropriate for outreach. {edit.backlinkSource && "I also confirmed the organization is based in the United States and does not prohibit the proposed outreach."}
          </label>
          <label>
            Why this organization fits
            <textarea
              name="reason"
              rows={2}
              defaultValue={r?.relevance_reason || (edit.backlinkSource ? "Identified through Bing competitor backlinks." : "")}
            />
          </label>
          <h3>Initial letter</h3>
          {category === "memorial_resource" && (
            <label>
              Verified article or page title
              <input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
          )}
          <div className="oaLine">
            <button
              type="button"
              disabled={!template}
              onClick={() => {
                if (
                  !body ||
                  window.confirm(
                    "Replace subject and body with the personalized template?",
                  )
                ) {
                  setSubject(undefined);
                  setBody(undefined);
                }
              }}
            >
              Apply personalized template
            </button>
            <small>Reapply after changing contact or category.</small>
          </div>
          <label>
            Subject
            <input
              name="subject"
              required
              value={subject}
              readOnly={manualAdd}
              onChange={(e) => setSubject(e.target.value)}
            />
          </label>
          <label>
            Message
            <textarea
              rows={12}
              name="body"
              required
              value={body}
              readOnly={manualAdd}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          <small>Standard signature and opt-out</small>
          <pre>{footer}</pre>
          <details>
            <summary>Preview seven-day follow-up</summary>
            <pre>
              {personalize(
                d.templates.find(
                  (t) =>
                    t.organization_type === category &&
                    t.email_type === "followup",
                )?.body_template,
              )}
            </pre>
          </details>
          {!locked && <button className="primary" disabled={manualAdd && (!verified || !d.settings.auto_approve)}>{manualAdd ? "Add and approve prospect" : "Save draft"}</button>}
        </fieldset>
      </form>
    </section>
  );
}
export default function OutreachClient() {
  const [data, setData] = useState<Data>();
  const [domainRefresh, refreshDomains] = useState(0);
  const [domainStatus, setDomainStatus] = useState("");
  const [busy, setBusy] = useState(true),
    [notice, notify] = useState(""),
    [error, fail] = useState("");
  const [tab, setTab] = useState(tabs[0]),
    [search, find] = useState(""),
    [filter, setFilter] = useState(""),
    [state, setState] = useState(""),
    [sortBy, setSortBy] = useState<"name" | "status">("name");
  const [selected, pick] = useState<string[]>([]),
    [edit, open] = useState<Edit>();
  const guard = useRef(false);
  function go(t: string) {
    setTab(t);
    open(undefined);
    find("");
    setFilter("");
    setState("");
    pick([]);
    window.scrollTo(0, 0);
  }
  async function load() {
    const next: Data = await request("load");
    setData(withResearchUnsubscribeStatuses(next));
    refreshDomains((n) => n + 1);
    pick([]);
  }
  useEffect(() => {
    let live = true;
    request("load")
      .then((d) => {
        if (live) setData(withResearchUnsubscribeStatuses(d));
      })
      .catch((e) => {
        if (live) fail(e.message);
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, []);
  const save: Save = async (action, values, message, after) => {
    if (guard.current) return;
    guard.current = true;
    setBusy(true);
    fail("");
    notify("");
    let changed = false;
    try {
      if (action !== "load") {
        await request(action, values);
        changed = true;
      }
      await load();
      if (after) go(after);
      notify(message);
    } catch (e) {
      if (changed) {
        setData(undefined);
        open(undefined);
        fail("Saved, but refresh failed. Reload to see the latest records.");
      } else fail(e instanceof Error ? e.message : "Request failed.");
    } finally {
      guard.current = false;
      setBusy(false);
      window.scrollTo(0, 0);
    }
  };
  const d = data;
  const progress = d ? outreachProgress(d) : undefined;
  const research = tab === "Research";
  const status = (r: Row) =>
    research
      ? researchStatus(r)
      : letterReviewStatus(d!, r);
  const list = d ? (research ? d.candidates : d.orgs) : [];
  const visible = list
    .filter(
      (r) =>
        (!state || r.state === state) &&
        (!filter ||
          (filter === "ready"
            ? ready(r) && !suppressed(d!, r)
            : filter === "needs_review_all" ? researchNeedsReview(r)
            : filter === "manual_contact_review" ? manualContactReview(r) : filter === status(r))) &&
        [r.organization_name, r.organization_type, r.city, r.contact_email]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort((a, b) => {
      const order = research
        ? researchStatusOptions
        : ["draft", "approved", "previously_contacted", "responded", "interested", "no_response", "backlink_added", "rejected", "suppressed"];
      const rank = (r: Row) => {
        const index = order.indexOf(status(r));
        return index < 0 ? order.length : index;
      };
      return (sortBy === "status" ? rank(a) - rank(b) : 0) ||
        a.organization_name.localeCompare(b.organization_name);
    });
  const chosen = visible.filter((r) => selected.includes(r.id));
  function decide(rows: Row[], approve = false) {
    if (
      !rows.length ||
      !confirm(
        (approve ? "Approve " : "Reject ") +
          rows.length +
          " selected " +
          (research ? "candidates" : "letters") +
          "? No email will be sent.\n\n" +
          rows.map((r) => r.organization_name).join("\n"),
      )
    )
      return;
    void save(
      research ? "rejectCandidates" : approve ? "approve" : "reject",
      { items: rows.map((r) => ({ id: r.id, version: r.review_version })) },
      rows.length + (approve ? " approved." : " rejected.") + " No email sent.",
    );
  }
  const eligible = (r: Row) =>
    research
      ? ["pending", "needs_review"].includes(r.status)
      : !suppressed(d!, r) &&
        !d!.messages.some((m) => m.organization_id === r.id) &&
        ["candidate", "needs_review", "eligible", "declined"].includes(
          r.status,
        ) &&
        r.review_state !== "rejected";
  const routine =
    !research && d
      ? visible.filter((r) => ready(r) && routineDraft(d, r)).slice(0, 100)
      : [];
  const selectable = visible.filter(eligible).slice(0, 100);
  return (
    <main className="oa">
      <header>
        <div>
          <a href="/admin/beta-codes">← Administration</a>
          <h1>Outreach Administration</h1>
          <p>MyEMemorial · National outreach</p>
        </div>
        {d && (
          <div>
            <div>
              Automatic approval {d.settings.auto_approve ? "on" : "off"}
            </div>
            <button
              type="button"
              disabled={busy}
              style={{ color: "#991b1b", borderColor: "#991b1b" }}
              onClick={() =>
                void save(
                  "stopOutreach",
                  {},
                  "Automatic approval and sending are off. Existing decisions are unchanged.",
                )
              }
            >
              Emergency stop
            </button>{" "}
            <Status v={d.settings.enabled ? "enabled" : "sending paused"} />
            <p>
              {d.settings.daily_new_limit} new per weekday ·{" "}
              {d.settings.followup_days} days to follow up
            </p>
          </div>
        )}
      </header>
      {error && (
        <p className="oaError" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="oaNotice" role="status">
          {notice}
        </p>
      )}
      {busy && <p role="status">Updating outreach records…</p>}
      {!d && !busy && (
        <div className="oaLine">
          <a href="/login?mode=login&redirect=%2Fadmin%2Foutreach">
            Administrator sign-in
          </a>
          <button onClick={() => location.reload()}>Retry</button>
        </div>
      )}
      {d && (
        <fieldset disabled={busy}>
          <ProgramHealth load={loadProgramHealth} />
          <div className="oaStats" aria-label="Backlink outreach statistics">
            {[
              ["Approved Letters Ready to Send", d.dashboardCounts?.approved_remaining ?? "Unavailable"],
              ["Approved Letters Sent today", d.dashboardCounts?.approved_sent_today ?? "Unavailable"],
              ["Letters Sent this Promotion to Date", d.dashboardCounts?.approved_sent ?? "Unavailable"],
              ["Total Organizations Contacted", progress?.contacted.length],
              ["Organizations Followed Up With", progress?.followed.length],
              ["Active Backlinks", progress?.active.length],
            ].map(([k, n]) => (
              <div key={k}>
                <small>{k}</small>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
          <small>
            Sent counts accepted
            initial letters once per approved organization. Today resets at midnight Eastern time. Contacts include earlier
            recorded outreach; contacts and follow-ups count each organization once.
            Active backlinks count individual verified links.
          </small>
          <nav aria-label="Outreach sections">
            {tabs.map((t) => (
              <button
                key={t}
                aria-pressed={tab === t}
                onClick={() => {
                  if (!edit || confirm("Close this letter without saving?")) {
                    go(t);
                    notify("");
                    fail("");
                  }
                }}
              >
                {t === "Research" ? "Prospect Discovery" : t === "Competitor Domains" ? "Backlink Sources" : t}
              </button>
            ))}
            {!edit && (
              <button onClick={() => save("load", {}, "Records refreshed.")}>
                Refresh
              </button>
            )}
          </nav>
          {edit ? (
            edit.researchDetails && edit.r ? (
              <ResearchDetailsEditor r={edit.r} d={d} close={() => open(undefined)} save={save} viewLetter={(o) => {setTab("Letters");open({r:o});}} />
            ) : !edit.candidate && edit.r && historicalContactEditable(d, edit.r) ? (
              <HistoricalContactEditor r={edit.r} close={() => open(undefined)} save={save} />
            ) : (
              <Editor d={d} edit={edit} close={() => open(undefined)} save={save} />
            )
          ) : tab === "Competitor Domains" ? (
            <CompetitorDomains refresh={domainRefresh} status={domainStatus} setStatus={setDomainStatus} orgs={d.orgs} onManualAdd={(source) => {open({backlinkSource:source});window.scrollTo(0,0);}} />
          ) : research || tab === "Letters" ? (
            <section className="oaCard">
              <div className="oaLine">
                <h2>
                  {research ? "Prospect discovery · research candidates" : "Outreach letters"} ·{" "}
                  {visible.length}
                </h2>
                <button className="primary" onClick={() => open({})}>
                  + Add Prospect
                </button>
              </div>
              <p>
                {research
                  ? "Verify the source and business contact before saving a letter. Delivery results reflect recorded provider feedback; Hard bounces are classified as invalid email by Bulko; other failures are shown separately. Permission holds and opt-outs remain in force."
                  : "Approve verified recipients together without opening each letter. The template batch skips edited drafts, missing information and prior contacts. No email will be sent."}
              </p>
              {research && <p>Legacy discovery inventory: {d.domainQueue ? d.domainQueue.unreviewed+d.domainQueue.on_hold : "Unavailable"} unresolved backlink domains. <button type="button" onClick={() => go("Competitor Domains")}>View backlink sources</button></p>}
              {research && <div className="oaLine">
                <button type="button" onClick={() => {setFilter("needs_review_all");setState("");find("");pick([]);}}>Needs review ({d.candidates.filter(researchNeedsReview).length})</button>
                <button onClick={() => {setFilter("manual_contact_review");setState("");find("");pick([]);}}>Manual contact review ({d.candidates.filter(manualContactReview).length})</button>
                <button type="button" onClick={() => {setFilter("permission_hold");setState("");find("");pick([]);}}>Access Restricted - Manual needed ({d.candidates.filter(r=>researchStatus(r)==="permission_hold").length})</button>
                <small>Needs review includes all unresolved candidates, including permission holds. Manual contact review is a narrower contact or access filter.</small>
              </div>}
              <div className="oaLine">
                <input
                  aria-label="Search"
                  placeholder="Organization, city, category or email"
                  value={search}
                  onChange={(e) => {
                    find(e.target.value);
                    pick([]);
                  }}
                />
                <select
                  aria-label="Filter state"
                  value={state}
                  onChange={(e) => {
                    setState(e.target.value);
                    pick([]);
                  }}
                >
                  <option value="">All states</option>
                  {states.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <select
                  aria-label="Filter status"
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    pick([]);
                  }}
                >
                  <option value="">All statuses</option>
                  {(research
                    ? ["needs_review_all", ...researchStatusOptions, "manual_contact_review"]
                    : ["draft", "ready", "approved", "previously_contacted", "responded", "interested", "backlink_added", "no_response", "rejected", "suppressed"]
                  ).map((s) => (
                    <option value={s} key={s}>
                      {s === "needs_review_all" ? "Needs review (all unresolved)" : !research && s === "draft" ? "Legacy drafts" : !research && s === "ready" ? "Legacy drafts awaiting approval" : label(s)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Sort records"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value === "status" ? "status" : "name");
                    pick([]);
                  }}
                >
                  <option value="name">Sort: Name (A–Z)</option>
                  <option value="status">Sort: Status</option>
                </select>
              </div>
              {!research && (
                <button
                  type="button"
                  disabled={!routine.length}
                  onClick={() => decide(routine, true)}
                >
                  Approve matching recipients in current results (
                  {routine.length})
                </button>
              )}
              <div className="oaLine">
                <label className="oaCheck">
                  <input
                    type="checkbox"
                    checked={
                      !!selectable.length &&
                      selectable.every((r) => selected.includes(r.id))
                    }
                    onChange={(e) =>
                      pick(e.target.checked ? selectable.map((r) => r.id) : [])
                    }
                  />
                  Select available ({selectable.length})
                </label>
                {!research && (
                  <button
                    className="primary"
                    disabled={!chosen.length || chosen.some((r) => !ready(r))}
                    onClick={() => decide(chosen, true)}
                  >
                    Approve ({chosen.length})
                  </button>
                )}
                <button
                  disabled={!chosen.length}
                  onClick={() => decide(chosen)}
                >
                  Reject ({chosen.length})
                </button>
              </div>
              {research && d.orgs.some((o) => o.delivery_status && o.delivery_status !== "delivered") && (
                <details>
                  <summary>Organizations with delivery problems ({d.orgs.filter(o => o.delivery_status && o.delivery_status !== "delivered").length})</summary>
                  {d.orgs.filter(o => o.delivery_status && o.delivery_status !== "delivered").map(o => (
                    <article key={"delivery-" + o.id}>
                      <div className="oaGrow">
                        <b>{o.organization_name}</b>
                        <p>{o.delivery_reason}</p>
                        <External href={o.website_url}>Website</External>
                      </div>
                      <Status v={o.delivery_status!} />
                      {suppressed(d, o) && <Status v="suppressed" />}
                    </article>
                  ))}
                </details>
              )}
              {!visible.length && <p>No matching records.</p>}
              {visible.map((r) => (
                <article key={r.id}>
                  <input
                    type="checkbox"
                    aria-label={"Select " + r.organization_name}
                    checked={selected.includes(r.id)}
                    disabled={
                      !eligible(r) ||
                      (!selected.includes(r.id) && selected.length >= 100)
                    }
                    onChange={(e) =>
                      pick(
                        e.target.checked
                          ? [...selected, r.id]
                          : selected.filter((id) => id !== r.id),
                      )
                    }
                  />
                  <div className="oaGrow">
                    <b>{r.organization_name}</b>
                    <p>
                      {[r.city, r.state, label(r.organization_type)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <External href={r.website_url}>Website</External>{" "}
                    {research && <><External href={r.manual_research?.facebook}>Facebook</External>{r.manual_research?.email && <span> · {r.manual_research.email} (manual research)</span>}</>}
                    {!research && (
                      <>
                        <span>
                          {r.contact_email} ·{" "}
                          {r.contact_verified_at ? "Verified" : "Unverified"}
                        </span>{" "}
                        <External href={r.contact_source_url}>Source</External>
                      </>
                    )}
                    {r.draft_body && (
                      <details>
                        <summary>{r.draft_subject}</summary>
                        <pre>{r.draft_body}</pre>
                      </details>
                    )}
                  </div>
                  {r.delivery_reason && <small>{r.delivery_reason}</small>}
                  <Status v={status(r)} />
                  {r.delivery_status && status(r) !== r.delivery_status && <Status v={r.delivery_status} />}
                  {research && <button onClick={() => {open({r,candidate:true,researchDetails:true});window.scrollTo(0,0);}}>Edit research details</button>}
                  {research && r.status === "rejected" && (
                    <button onClick={() => {
                      if (window.confirm("Reopen this rejected prospect for manual review? No email will be approved or sent."))
                        void save("reopenCandidate", { id: r.id }, "Prospect reopened for manual review. Use Review to enter the verified contact. No email sent.");
                    }}>Reopen for review</button>
                  )}
                  {(!research || eligible(r)) && (
                    <button
                      onClick={() => {
                        open({ r, candidate: research });
                        window.scrollTo(0, 0);
                      }}
                    >
                      {research ? "Review" : historicalContactEditable(d, r) ? "Edit contact details" : "View / edit"}
                    </button>
                  )}
                  {!research && eligible(r) && ready(r) && (
                    <button
                      className="primary"
                      onClick={() => decide([r], true)}
                    >
                      Approve
                    </button>
                  )}
                </article>
              ))}
            </section>
          ) : (
            <Tracking key={tab} d={d} tab={tab} save={save} />
          )}
        </fieldset>
      )}
    </main>
  );
}

function CompetitorDomains({ refresh, status, setStatus, orgs, onManualAdd }: { refresh: number; status: string; setStatus: (status:string)=>void; orgs: Row[]; onManualAdd: (source:CompetitorDomain)=>void }) {
  const [domains, setDomains] = useState<CompetitorDomain[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<CompetitorDomainSort>("recent");
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [importing, setImporting] = useState(false);
  const [importNote, setImportNote] = useState("");
  const [dispositionNote, setDispositionNote] = useState("");
  const [disposing, setDisposing] = useState(false);
  const dispositionGuard = useRef(false);
  useEffect(() => {
    let live = true;
    setDomains(null);
    setError("");
    request("competitorDomains")
      .then((result) => {
        if (!Array.isArray(result.domains)) throw Error("Domain inventory unavailable.");
        if (live) setDomains(result.domains);
      })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : "Unable to load domains."); });
    return () => { live = false; };
  }, [refresh, retry]);
  const all = domains ?? [];
  const existingDomains = new Set(orgs.flatMap(r => {
    try { return [new URL(r.website_url).hostname.toLowerCase().replace(/^www\./, "")]; } catch { return []; }
  }));
  const displayStatus = (r:CompetitorDomain) => competitorDomainStatus(r, existingDomains);
  const statuses = [...new Set([...competitorDomainStatuses, ...all.map(displayStatus)])];
  const counts = new Map<string, number>();
  for (const r of all) { const s = displayStatus(r); counts.set(s, (counts.get(s) ?? 0) + 1); }
  const results = filterCompetitorDomains(all, query, status, sort, existingDomains);
  const pageSize = 25;
  const totalPages = Math.max(1, Math.ceil(results.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const first = (currentPage - 1) * pageSize;
  const shown = results.slice(first, first + pageSize);
  const checked = (value: string | null) => value
    ? new Date(value).toLocaleString("en-US", {
      timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short",
    }) + " ET"
    : "Not yet checked";
  return (
    <section className="oaCard" aria-label="Competitor domains">
      <div className="oaLine">
        <h2>Competitor domains{domains ? ` · ${all.length}` : ""}</h2>
      </div>
      <p>Import a Bing Similar Sites referring-domain CSV with MyEMemorial, EverLoved and ForeverMissed. New domains remain backlink sources until qualified; existing records and outreach history are preserved.</p>
      <label>Import Bing backlink report
        <input type="file" accept=".csv,text/csv" disabled={importing} onChange={async (e) => {
          const input=e.currentTarget, file=input.files?.[0];
          if (!file) return;
          if (file.size>512000) { setImportNote("Choose a CSV under 512 KB."); input.value=""; return; }
          if (!window.confirm("Import new Bing backlink sources only? No prospects will be approved and no email will be sent.")) { input.value=""; return; }
          setImporting(true); setImportNote("");
          try {
            const result=await request("importBingBacklinks",{csv:await file.text()});
            setImportNote(`Imported ${result.added} new sources; skipped ${result.skipped} of ${result.total} report rows. No emails sent.`);
            setPage(1);setRetry(n=>n+1);
          } catch(e) {setImportNote(e instanceof Error ? e.message : "Import not confirmed.");}
          finally {setImporting(false); input.value="";}
        }}/>
      </label>
      {importing && <p role="status">Importing backlink sources…</p>}
      {importNote && <p role="status">{importNote}</p>}
      {dispositionNote && <p role="status">{dispositionNote}</p>}
      {error ? <div className="oaLine"><p className="oaError" role="alert">{error}</p><button onClick={() => setRetry((n) => n + 1)}>Retry</button></div>
        : !domains ? <p role="status">Loading competitor domains…</p>
        : <>
          <div className="oaLine">
            <button type="button" onClick={() => {setStatus(accessRestrictedStatus);setQuery("");setPage(1);}}>Access Restricted - Manual needed ({counts.get(accessRestrictedStatus) ?? 0})</button>
            <button type="button" onClick={() => {setStatus(manualFacebookStatus);setQuery("");setPage(1);}}>Requires Manual Facebook Approval ({counts.get(manualFacebookStatus) ?? 0})</button>
            <button type="button" onClick={() => {setStatus(locationReviewStatus);setQuery("");setPage(1);}}>US Location Unconfirmed ({counts.get(locationReviewStatus) ?? 0})</button>
            <small>Confirm the organization is US-based before verifying its published business contact. No automatic Facebook requests are made.</small>
          </div>
          <div className="oaLine">
            <input aria-label="Search competitor domains" placeholder="Domain, organization or qualification note" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} />
            <select aria-label="Filter competitor domain status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">All statuses ({all.length})</option>
              {statuses.map((s) => <option key={s} value={s}>{label(s)} ({counts.get(s) ?? 0})</option>)}
            </select>
            <select aria-label="Sort competitor domains" value={sort} onChange={(e) => { setSort(e.target.value as CompetitorDomainSort); setPage(1); }}>
              <option value="recent">Most recently checked</option>
              <option value="domain">Domain (A–Z)</option>
              <option value="status">Status</option>
            </select>
          </div>
          <div className="oaLine" aria-label="Competitor domains pagination">
            <small role="status">{results.length ? `${first + 1}–${first + shown.length} of ${results.length} matching domains` : "No matching domains"}</small>
            <button disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
            <small>Page {currentPage} of {totalPages}</small>
            <button disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>Next</button>
          </div>
          {shown.map((r) => <article key={r.domain}>
            <div className="oaGrow">
              <b>{r.domain}</b>
              <p>Last checked: {checked(r.checked_at)}</p>
              <p>EverLoved backlinks: {r.everloved_backlinks} · ForeverMissed backlinks: {r.forevermissed_backlinks}</p>
              <p style={{ whiteSpace: "pre-wrap" }}>{r.research_note || (r.status === "pending" ? "Not yet reviewed." : "No saved qualification note.")}</p>
              {r.contact_discovery && <p>Contact discovery: {label(r.contact_discovery.outcome)}{r.contact_discovery.failure_detail ? " — "+label(r.contact_discovery.failure_detail) : ""} · {checked(r.contact_discovery.completed_at)}</p>}
              <External href={r.website_url ?? undefined}>Website</External>{" "}
              <External href={r.evidence_url ?? undefined}>Saved evidence</External>{" "}
              <External href={r.contact_discovery?.facebook_url ?? undefined}>Official Facebook (manual check)</External>
              {manualBacklinkStatuses.includes(displayStatus(r)) && <>
                {displayStatus(r) === accessRestrictedStatus && <p>Automatic access or permission could not be established. Manually verify the US organization, published business contact and suitability for outreach.</p>}
                {displayStatus(r) === locationReviewStatus && <p>Confirm a US business location before adding this prospect.</p>}
                {!r.contact_discovery?.facebook_url && displayStatus(r) === manualFacebookStatus && <p>No official Facebook link saved. Find the official page manually.</p>}
                <button type="button" disabled={disposing} onClick={() => onManualAdd(r)}>Add verified prospect</button>
                <button type="button" disabled={disposing} onClick={async () => {
                  if (dispositionGuard.current) return;
                  const reason = window.prompt("Mark " + r.domain + " ineligible? Enter the reason (for example, outside the United States).");
                  if (!reason?.trim()) return;
                  if (reason.trim().length > 500) {setDispositionNote("Please use a reason under 500 characters.");return;}
                  dispositionGuard.current = true;
                  setDisposing(true);setDispositionNote("");
                  try {
                    const result = await request("markBacklinkIneligible",{domain:r.domain,reason:reason.trim(),expectedStatus:r.status,expectedCheckedAt:r.checked_at,expectedNote:r.research_note});
                    if (result.domain !== r.domain || result.status !== "ineligible") throw Error("Disposition not confirmed. Refresh before retrying.");
                    setDomains(previous=>previous?.map(item=>item.domain===r.domain?{...item,...result}:item)??null);
                    setDispositionNote(r.domain + " marked ineligible. No email sent.");
                  } catch(e) {setDispositionNote(e instanceof Error ? e.message : "Unable to save disposition.");}
                  finally {dispositionGuard.current=false;setDisposing(false);}
                }}>Mark ineligible</button>
              </>}
            </div>
            <Status v={displayStatus(r)} />
          </article>)}
        </>}
    </section>
  );
}

function TestEmail({ d, save }: { d: Data; save: Save }) {
  const recipients = d.testRecipients ?? [];
  const history = [...(d.testHistory ?? [])].sort((a,b) => b.created_at.localeCompare(a.created_at));
  const time = (v?: string | null) => v ? new Date(v).toLocaleString("en-US", { timeZone: "America/New_York", timeZoneName: "short" }) : "—";
  return (
    <section className="oaCard">
      <h2>Send Test Email</h2>
      <p>Send one internal test through the production Bulko connection. Campaign sending remains paused. Tests do not count toward outreach or follow-ups.</p>
      {!recipients.length && <p>Production test addresses or SMTP configuration are unavailable.</p>}
      {d.settings.enabled && <p>Pause campaign sending before testing.</p>}
      <form onSubmit={(e) => {
        const fields = form(e);
        const recipient = recipients.find(r => r.key === fields.recipient);
        if (recipient && confirm("Send one internal test to " + recipient.address + "?"))
          void save("testSend", { recipient: recipient.key, requestId: crypto.randomUUID() }, "Test recorded. Review the delivery status below.");
      }}>
        <label>Test recipient
          <select name="recipient" required defaultValue="">
            <option value="">Choose test address</option>
            {recipients.map(r => <option key={r.key} value={r.key}>{r.address}</option>)}
          </select>
        </label>
        <button className="primary" disabled={!recipients.length || d.settings.enabled}>Send Test Email</button>
      </form>
      <h3>Internal test history</h3>
      <p>Delivered means the receiving mail server accepted the message; check your Inbox and Spam/Junk folders separately. An uncertain submission is never retried automatically.</p>
      {!history.length && <p>No tests recorded.</p>}
      {history.map(m => <article className="oaCard" key={m.id}>
        <div className="oaLine"><strong>{m.recipient}</strong><Status v={m.status} /></div>
        <p>{m.subject}</p>
        <p>Requested: {time(m.created_at)} · SMTP accepted: {time(m.accepted_at)} · Delivery confirmed: {time(m.delivery_confirmed_at)}</p>
        {m.accepted_at && m.delivery_confirmed_at && <p>Delivery time: {Math.max(0, Math.round((Date.parse(m.delivery_confirmed_at)-Date.parse(m.accepted_at))/1000))} seconds after SMTP acceptance.</p>}
        {m.bulko_event && <p>Bulko event: {label(m.bulko_event)}</p>}
      </article>)}
    </section>
  );
}

function Tracking({ tab, d, save }: { tab: string; d: Data; save: Save }) {
  const org = (id: string) =>
    d.orgs.find((o) => o.id === id)?.organization_name || "Unassigned";
  const [by, group] = useState<"state" | "organization_type">("state");
  const targets = d.settings.research_geography.totals;
  const allocation = researchAllocation(d.settings.research_geography);
  const due = d.orgs
    .map((r) => ({ r, when: followup(d, r) }))
    .filter((x) => x.when)
    .sort((a, b) => a.when.localeCompare(b.when));
  if (tab === "Test Email") return <TestEmail d={d} save={save} />;
  if (tab === "Partners") return <PartnerAdmin d={d} save={save} />;
  if (tab === "Settings")
    return (
      <section className="oaCard">
        <h2>Campaign settings</h2>
        <h3>Automatic approval</h3>
        <p>
          Approve new verified research contacts using approved templates.
          Existing drafts stay unchanged. Exceptions remain for review. The
          emergency stop turns off automatic approval and sending. Research can
          still prepare drafts.
        </p>
        <button
          type="button"
          onClick={() => {
            const value = !d.settings.auto_approve;
            if (
              value &&
              !confirm(
                "Automatically approve future qualifying recipients without individual review? This does not enable sending.",
              )
            )
              return;
            void save(
              "automaticApproval",
              { value, version: d.settings.updated_at },
              value
                ? "Automatic approval is on. Sending unchanged."
                : "Automatic approval is off. Sending unchanged.",
            );
          }}
        >
          {d.settings.auto_approve
            ? "Turn off automatic approval"
            : "Turn on automatic approval"}
        </button>
        <p>
          Sending requires separate provider activation. Up to ten new contacts
          per weekday, 9 AM to 5 PM Eastern. One follow-up is eligible seven
          days after confirmed delivery. Bulko can confirm delivery
          automatically once connected. Queued messages wait.
        </p>
        <div className="oaLine">
          <button
            disabled={!d.settings.enabled}
            onClick={() => save("pause", {}, "Sending paused.")}
          >
            Pause sending
          </button>
          <button disabled>Resume sending</button>
        </div>
        <form
          onSubmit={(e) => {
            const fields = form(e);
            if (
              confirm(
                "Save the new-contact sending limit? Research limits will stay unchanged.",
              )
            )
              void save(
                "settings",
                {
                  limit: Number(fields.limit),
                  totals: targets,
                  version: d.settings.updated_at,
                },
                "Sending limit saved. Research limits unchanged.",
              );
          }}
        >
          <label>
            New contacts per weekday
            <input
              name="limit"
              type="number"
              min="0"
              max="10"
              required
              defaultValue={d.settings.daily_new_limit}
            />
          </label>
          <h3>Nationwide backlink research</h3>
          <p>
            {allocation.weeklySlots} shared research slots per week · {allocation.fourWeekSlots} over four weeks.
            {" "}All 50 U.S. states share the same research allocation. Prospects are prioritized by backlink relevance, not state quotas. Sending limits and qualification requirements are separate and unchanged.
          </p>
          <button className="primary">
            Save settings
          </button>
        </form>
      </section>
    );
  if (tab === "Opt-outs")
    return (
      <section className="oaCard">
        <h2>Suppressed addresses · {d.blocked.length}</h2>
        <p>
          Opt-outs block approval and cancel pending messages for the matching
          address. No mail is sent.
        </p>
        <form
          className="oaLine"
          onSubmit={(e) => {
            const v = form(e);
            if (
              confirm("Suppress " + v.email + " and cancel pending messages?")
            )
              void save("suppress", v, "Address suppressed.");
          }}
        >
          <label>
            Email address
            <input type="email" required name="email" />
          </label>
          <label>
            Reason
            <input name="reason" required defaultValue="Unsubscribe request" />
          </label>
          <button className="primary">Suppress address</button>
        </form>
        {d.blocked.map((s) => (
          <article key={s.email_address}>
            <b>{s.email_address}</b>
            {s.reason} · {date(s.created_at)}
          </article>
        ))}
      </section>
    );
  const progress = outreachProgress(d);
  if (tab === "No response" || tab === "Followed up") {
    const waiting = tab === "No response";
    const entries = waiting ? progress.waiting : progress.followed;
    const sentDate = (value: string) =>
      new Date(
        value.length === 10 ? value + "T12:00:00Z" : value,
      ).toLocaleDateString("en-US", {
        timeZone: "America/New_York",
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    return (
      <section className="oaCard">
        <h2>
          {tab} · {entries.length}
        </h2>
        <p>
          {waiting
            ? "Companies still awaiting a reply. Verified backlinks move to Active backlinks automatically."
            : "Follow-up history by site, including companies that previously replied."}{" "}
          Dates are Eastern time.
        </p>
        {!entries.length && (
          <p>
            {waiting
              ? "No companies awaiting a response."
              : "No follow-ups sent yet."}
          </p>
        )}
        {entries.map(({ r, initial, follow, answered }) => (
          <article key={r.id}>
            <div className="oaGrow">
              <b>{r.organization_name}</b>
              <p>
                <External href={r.website_url}>{r.website_url}</External>
              </p>
              <p>
                Initial email ·{" "}
                {initial ? sentDate(initial) : "Date unavailable"}
              </p>
              <p>
                Follow-up email ·{" "}
                {follow ? "Sent " + sentDate(follow) : "Not sent"}
              </p>
              {r.manual_followup_group && (
                <small>
                  Manually recorded · one email may cover multiple sites
                </small>
              )}
            </div>
            <Status
              v={
                progress.active.some((l) => l.organization_id === r.id)
                  ? "Active backlink"
                  : answered
                    ? "Reply recorded"
                    : suppressed(d, r)
                      ? "Suppressed"
                      : waiting
                        ? "No response"
                        : label(r.status)
              }
            />
          </article>
        ))}
      </section>
    );
  }
  const activeOnly = tab === "Active backlinks";
  const links = activeOnly ? progress.active : d.links;
  if (tab === "Backlinks" || activeOnly)
    return (
      <section className="oaCard">
        <h2>
          {activeOnly ? "Active backlinks" : "Backlinks"} · {links.length}
        </h2>
        {activeOnly ? (
          <p>
            Currently verified links. All records and prior checks remain in
            Backlinks.
          </p>
        ) : (
          <>
            <p>
              Record the exact page that links to MyEMemorial. Enable daily
              checks below each saved link only where automated access is
              permitted. Two consecutive scans without a previously verified
              link mark it removed. Check redirects and JavaScript-generated
              links manually.
            </p>
            <form
              className="oaLine"
              onSubmit={(e) => {
                const v = form(e);
                void save("link", v, "Backlink recorded for verification.");
              }}
            >
              <Picker d={d} />
              <label>
                Source page
                <input
                  type="url"
                  name="source"
                  required
                  placeholder="https://"
                />
              </label>
              <label>
                Destination
                <input
                  name="target"
                  type="url"
                  defaultValue="https://www.myememorial.com/"
                  required
                />
              </label>
              <button className="primary">Record link</button>
            </form>
          </>
        )}
        {!links.length && (
          <p>
            {activeOnly
              ? "No active backlinks yet."
              : "No backlinks recorded yet."}
          </p>
        )}
        {links.map((l) => (
          <article key={l.id}>
            <div className="oaGrow">
              <b>{org(l.organization_id)}</b>
              <p>
                <External href={l.source_url}>{l.source_url}</External>
              </p>
              <p>
                <External href={l.destination_url}>
                  {l.destination_url}
                </External>
              </p>
              <p>
                Checked {date(l.last_checked_at)} ·{" "}
                {l.check_note || "Awaiting check"}
              </p>
              <p>
                First verified {date(l.first_verified_at)} · Last seen{" "}
                {date(l.last_seen_at)} · Last removed {date(l.removed_at)}
              </p>
              <details>
                <summary>
                  Daily checks ·{" "}
                  {l.permission_until &&
                  Date.parse(l.permission_until) > Date.now()
                    ? "on until " +
                      new Date(l.permission_until).toISOString().slice(0, 10) +
                      " UTC"
                    : "off"}
                </summary>
                <form
                  key={l.check_version}
                  onSubmit={(e) => {
                    const v = form(e);
                    void save(
                      "monitorLink",
                      { ...v, id: l.id, version: l.check_version },
                      "Monitoring preference saved.",
                    );
                  }}
                >
                  <label>
                    Permission for this page
                    <select
                      name="basis"
                      defaultValue={l.check_permission || "off"}
                    >
                      <option value="off">Off · manual checks only</option>
                      <option value="written_permission">
                        Written permission received
                      </option>
                      <option value="terms_explicitly_allow">
                        Site terms explicitly allow checks
                      </option>
                      <option value="owned_website">We own the website</option>
                    </select>
                  </label>
                  <label>
                    Stop on (UTC, within one year)
                    <input
                      type="date"
                      name="until"
                      defaultValue={l.permission_until?.slice(0, 10)}
                    />
                  </label>
                  <button>Save monitoring</button>
                </form>
              </details>
              {!!l.check_history?.length && (
                <details>
                  <summary>Recent checks</summary>
                  {l.check_history.map((h) => (
                    <p key={h.at}>
                      {new Date(h.at).toLocaleString()} · {label(h.status)} ·{" "}
                      {h.note}
                    </p>
                  ))}
                </details>
              )}
            </div>
            <Status v={l.status} />
            <form
              className="oaLine"
              onSubmit={(e) => {
                const v = form(e);
                void save(
                  "checkLink",
                  { ...v, id: l.id },
                  "Manual link check recorded.",
                );
              }}
            >
              <select
                aria-label="Manual result"
                name="status"
                required
                defaultValue=""
              >
                <option value="">Manual result</option>
                <option value="active">Active</option>
                <option value="removed">Removed</option>
                <option value="inaccessible">Inaccessible</option>
              </select>
              <button>Save check</button>
            </form>
          </article>
        ))}
      </section>
    );
  if (tab === "Performance")
    return (
      <section className="oaCard">
        <div className="oaLine">
          <h2>Outreach performance</h2>
          <select
            aria-label="Group by"
            value={by}
            onChange={(e) =>
              group(e.target.value === "state" ? "state" : "organization_type")
            }
          >
            <option value="state">By state</option>
            <option value="organization_type">By category</option>
          </select>
        </div>
        <p>
          All-time counts from recorded activity. Weekly reports appear here
          once entered.
        </p>
        <div className="oaScroll">
          <table>
            <thead>
              <tr>
                {[
                  by === "state" ? "State" : "Category",
                  "Open research",
                  "Organizations",
                  "Approved",
                  "Sent",
                  "Replies",
                  "Active links",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...new Set([...d.orgs, ...d.candidates].map((o) => o[by]))]
                .sort()
                .map((k) => {
                  const rows = d.orgs.filter((o) => o[by] === k);
                  const ids = new Set(rows.map((o) => o.id));
                  const msgs = d.messages.filter((m) =>
                    ids.has(m.organization_id),
                  );
                  return (
                    <tr key={k}>
                      <td>{label(k)}</td>
                      <td>
                        {
                          d.candidates.filter(
                            (c) =>
                              c[by] === k &&
                              ["pending", "needs_review"].includes(c.status),
                          ).length
                        }
                      </td>
                      <td>{rows.length}</td>
                      <td>
                        {
                          rows.filter(
                            (o) =>
                              o.review_state === "approved" &&
                              !suppressed(d, o),
                          ).length
                        }
                      </td>
                      <td>
                        {
                          msgs.filter(
                            (m) => m.direction === "outgoing" && m.sent_at,
                          ).length
                        }
                      </td>
                      <td>
                        {msgs.filter((m) => m.email_type === "reply").length}
                      </td>
                      <td>
                        {
                          d.links.filter(
                            (l) =>
                              ids.has(l.organization_id) &&
                              l.status === "active",
                          ).length
                        }
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>
    );
  return (
    <section className="oaCard">
      <h2>Delivery reporting</h2>
      <p>
        Bulko ·{" "}
        {!d.settings.bulko_configured
          ? "Signing secret not configured"
          : d.settings.bulko_test_at || d.settings.bulko_matched_at
            ? "Signed event received"
            : "Waiting for a signed event"}
      </p>
      <p>
        Last test ·{" "}
        {d.settings.bulko_test_at
          ? new Date(d.settings.bulko_test_at).toLocaleString()
          : "None"}
        <br />
        Last matched event ·{" "}
        {d.settings.bulko_matched_at
          ? new Date(d.settings.bulko_matched_at).toLocaleString()
          : "None"}
      </p>
      {d.settings.bulko_unmatched_at && (
        <p>
          Last unmatched event ·{" "}
          {new Date(d.settings.bulko_unmatched_at).toLocaleString()}. Check the
          provider log for messages sent outside this dashboard or mismatched
          IDs.
        </p>
      )}
      <p>
        Delivered means the receiving mail server accepted the email. Inbox
        placement is unknown.
      </p>
      <h2>Correspondence · {d.messages.length}</h2>
      <p>
        Shared mailbox · Last successful check{" "}
        {d.settings.reply_checked_at
          ? new Date(d.settings.reply_checked_at).toLocaleString()
          : "pending"}
        . Checks run every 15 minutes for recorded recipients. Check Outlook for
        replies from other addresses and use Opt-outs for missed requests.
      </p>
      {d.settings.reply_check_failed_at &&
      d.settings.reply_check_failed_at > (d.settings.reply_checked_at || "") ? (
        <p role="alert">
          Mailbox check failed. Review Outlook before following up.
        </p>
      ) : d.settings.reply_checked_at &&
        Date.now() - Date.parse(d.settings.reply_checked_at) > 35 * 60000 ? (
        <p role="alert">
          Mailbox check overdue. Review Outlook before following up.
        </p>
      ) : null}
      <details>
        <summary>Log a previously sent letter</summary>
        <p>
          Only record a letter already submitted outside this dashboard. This
          does not send an email.
        </p>
        <form
          onSubmit={(e) => {
            const v = form(e),
              r = d.orgs.find((o) => o.id === v.id);
            if (
              r &&
              confirm(
                "Record a previous submission for " + r.organization_name + "?",
              )
            )
              void save(
                "logSent",
                {
                  ...v,
                  version: r.review_version,
                  sent: new Date(String(v.sent)).toISOString(),
                },
                "Submission recorded.",
              );
          }}
        >
          <label>
            Approved letter
            <select name="id" required defaultValue="">
              <option value="">Select organization</option>
              {d.orgs
                .filter(
                  (r) =>
                    r.review_state === "approved" &&
                    !suppressed(d, r) &&
                    !d.messages.some((m) => m.organization_id === r.id),
                )
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.organization_name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Submission time (local)
            <input name="sent" type="datetime-local" required />
          </label>
          <label>
            Provider status
            <select name="status">
              <option value="accepted">Accepted</option>
              <option value="queued">Queued</option>
              <option value="delivered">Delivered</option>
            </select>
          </label>
          <button>Record submission</button>
        </form>
      </details>
      <details>
        <summary>Record a reply</summary>
        <form
          onSubmit={(e) => {
            const v = form(e);
            if (
              confirm(
                "Record this incoming reply and stop follow-up reminders?",
              )
            )
              void save("reply", v, "Reply logged.");
          }}
        >
          <Picker d={d} />
          <label>
            Reply text
            <textarea name="body" required rows={4} />
          </label>
          <button>Log reply</button>
        </form>
      </details>
      <h3>Follow-up reminders</h3>
      {!due.length && <p>No follow-ups scheduled.</p>}
      {due.map(({ r, when }) => (
        <article key={r.id}>
          <b>{r.organization_name}</b>
          {date(when)}
          <Status v={Date.parse(when) <= Date.now() ? "due" : "upcoming"} />
        </article>
      ))}
      <h3>Message history</h3>
      {!d.messages.length && <p>No correspondence recorded.</p>}
      {[...d.messages]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((m) => (
          <article key={m.id}>
            <div className="oaGrow">
              <b>{org(m.organization_id)}</b>
              <p>
                {label(m.email_type)} ·{" "}
                {m.response_category && (
                  <strong>
                    {
                      {
                        interested: "Possible interest · respond in Outlook",
                        unsubscribe: "Opted out",
                        automatic: "Automatic reply",
                        review: "Review in Outlook",
                      }[m.response_category]
                    }{" "}
                    ·{" "}
                  </strong>
                )}{" "}
                {date(m.received_at || m.sent_at || m.created_at)}
              </p>
              <details>
                <summary>{m.subject || "View message"}</summary>
                <pre>{m.body}</pre>
                {m.error_message}
              </details>
            </div>
            {m.bulko_event && <small>Bulko · {label(m.bulko_event)}</small>}
            <Status v={m.delivery_state || m.status} />
            {m.direction === "outgoing" &&
              m.status === "accepted" &&
              !m.bulko_event && (
                <form
                  className="oaLine"
                  onSubmit={(e) => {
                    const v = form(e);
                    void save(
                      "delivery",
                      { id: m.id, ...v },
                      "Delivery record updated.",
                    );
                  }}
                >
                  <select
                    aria-label="Provider status"
                    name="status"
                    required
                    defaultValue=""
                  >
                    <option value="">Provider status</option>
                    {["queued", "delivered", "failed", "bounced"].map((s) => (
                      <option key={s} value={s}>
                        {label(s)}
                      </option>
                    ))}
                  </select>
                  <button>Log status</button>
                </form>
              )}
          </article>
        ))}
    </section>
  );
}

function PartnerAdmin({ d, save }: { d: Data; save: Save }) {
  const [source, setSource] = useState("");
  const o = d.orgs.find((r) => r.id === source);
  function fields(p?: Partner) {
    return (
      <>
        <div className="oaLine">
          <label>
            Organization name
            <input
              name="name"
              required
              maxLength={150}
              defaultValue={p?.name ?? o?.organization_name}
            />
          </label>
          <label>
            Category
            <select
              name="category"
              required
              defaultValue={p?.category ?? o?.organization_type ?? ""}
            >
              <option value="">Choose category</option>
              {Object.entries(groups).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            City
            <input
              name="city"
              required
              maxLength={100}
              defaultValue={p?.city ?? o?.city}
            />
          </label>
          <label>
            State
            <select
              required
              name="state"
              defaultValue={p?.state ?? o?.state ?? ""}
            >
              <option value="">Choose state</option>
              {states.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Public website
          <input
            required
            type="url"
            name="website"
            placeholder="https://"
            maxLength={2048}
            defaultValue={p?.website ?? o?.website_url}
          />
        </label>
        <label>
          Description for families
          <textarea
            name="description"
            maxLength={500}
            required
            rows={3}
            defaultValue={p?.description}
          />
        </label>
      </>
    );
  }
  const entries = d.partners ?? [];
  return (
    <section className="oaCard">
      <div className="oaLine">
        <h2>
          Partners · {entries.filter((p) => p.published).length} published
        </h2>
        <a target="_blank" rel="noopener noreferrer" href="/partners">
          View public directory ↗
        </a>
      </div>
      <p>
        Only approved listings appear on Our Partners. Outreach approvals and
        backlinks do not publish listings. Use public information only.
      </p>
      <details key={entries.length}>
        <summary>Add a partner</summary>
        <label>
          Start from an organization (optional)
          <select value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">Enter manually</option>
            {d.orgs.map((r) => (
              <option key={r.id} value={r.id}>
                {r.organization_name}
              </option>
            ))}
          </select>
        </label>
        <form
          key={source}
          onSubmit={(e) =>
            void save(
              "partnerSave",
              form(e),
              "Partner draft saved. Review it before publishing.",
            )
          }
        >
          {fields()}
          <button className="primary">Save draft</button>
        </form>
      </details>
      {!entries.length && <p>No partner listings yet.</p>}
      {entries.map((p) => {
        const key = { id: p.id, version: p.version };
        return (
          <article key={p.version}>
            <div className="oaGrow">
              <b>{p.name}</b> <Status v={p.published ? "Published" : "Draft"} />
              <p>
                {groups[p.category]} · {p.city}, {p.state}
              </p>
              <p>{p.description}</p>
              <External href={p.website}>{p.website}</External>
              <details>
                <summary>Edit listing</summary>
                <form
                  onSubmit={(e) => {
                    const v = form(e);
                    if (
                      !p.published ||
                      confirm(
                        "Publish these edits to the public directory now?",
                      )
                    )
                      void save(
                        "partnerSave",
                        { ...key, ...v },
                        "Listing updated.",
                      );
                  }}
                >
                  {fields(p)}
                  <button>
                    {p.published
                      ? "Approve and publish changes"
                      : "Save draft changes"}
                  </button>
                </form>
              </details>
              <div className="oaLine">
                <button
                  className="primary"
                  onClick={() => {
                    if (
                      confirm(
                        (p.published ? "Unpublish " : "Approve and publish ") +
                          p.name +
                          "?",
                      )
                    )
                      void save(
                        "partnerVisibility",
                        { ...key, published: !p.published },
                        p.published
                          ? "Listing unpublished."
                          : "Listing published.",
                      );
                  }}
                >
                  {p.published ? "Unpublish" : "Approve and publish"}
                </button>
                {!p.published && (
                  <button
                    onClick={() => {
                      if (
                        confirm(
                          "Permanently remove the draft for " +
                            p.name +
                            "? Outreach records will stay unchanged.",
                        )
                      )
                        void save(
                          "partnerRemove",
                          key,
                          "Partner draft removed.",
                        );
                    }}
                  >
                    Remove draft
                  </button>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}

