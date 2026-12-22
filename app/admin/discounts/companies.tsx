"use client";

import Link from "next/link";
import { Tabs } from "@/components/tabs";
import { useState, useTransition, type ReactNode } from "react";
import { addStaff, removeMember, saveCompany, setMemberStatus } from "./actions";

export type Member = { userId: string; name: string; phone: string; status: string; email?: string };
export type Company = { id: number; name: string; percent: number; active: boolean; members: Member[] };

const field = "h-11 w-full rounded-md border px-3";
const primary = "h-11 rounded-md bg-primary px-4 font-semibold text-background disabled:opacity-50";
const plain = "h-11 rounded-md border px-4 disabled:opacity-40";
const row = "flex flex-wrap items-center justify-between gap-3 border-b py-2";

export function Popup({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-label={title}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border bg-surface text-foreground backdrop:bg-black/60"
    >
      <div className="space-y-4 p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="min-w-0 break-words font-display text-xl">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="size-11 shrink-0">✕</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

// Adds a new company, or edits the one passed in.
function CompanyForm({ company, onClose }: { company?: Company; onClose: () => void }) {
  const [name, setName] = useState(company?.name ?? "");
  const [percent, setPercent] = useState(String(company?.percent ?? ""));
  const [active, setActive] = useState(company?.active ?? true);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  return (
    <Popup title={company ? "Edit company" : "Add company"} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const result = await saveCompany(company?.id ?? null, name, Number(percent), active);
            if (result.error) return setError(result.error);
            onClose();
          });
        }}
        className="space-y-3"
      >
        <label className="block space-y-1">
          <span>Company name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required className={field} />
        </label>
        <label className="block space-y-1">
          <span>Discount (%)</span>
          <input type="number" min="1" max="100" value={percent} onChange={(e) => setPercent(e.target.value)} required className={field} />
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active
        </label>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" className={plain} onClick={onClose}>Cancel</button>
          <button disabled={busy} className={primary}>{busy ? "Saving…" : "Save company"}</button>
        </div>
      </form>
    </Popup>
  );
}

// Picks the addresses out of pasted text or a CSV, whatever the columns or separators.
const findEmails = (text: string) => [
  ...new Set((text.match(/[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? []).map((e) => e.replace(/^'+/, "").toLowerCase())),
];

function EmailForm({ companyId, onClose }: { companyId: number; onClose: () => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const [missing, setMissing] = useState<string[] | null>(null);
  const found = findEmails(text);

  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = ""; // so the same file can be picked again
    if (!file) return;
    setError("");
    if (file.size > 1_000_000) return setError("Use a CSV file under 1 MB.");
    const added = await file.text();
    if (!findEmails(added).length) return setError("No email addresses found in that file.");
    setText((current) => (current ? `${current}\n${added}` : added));
  }

  return (
    <Popup title="Add staff emails" onClose={onClose}>
      {missing ? (
        <div className="space-y-3">
          <p role="status">The others were added. No confirmed account was found for these {missing.length}:</p>
          <ul className="max-h-60 overflow-y-auto break-all text-sm">
            {missing.map((address) => <li key={address}>{address}</li>)}
          </ul>
          <p className="text-sm opacity-70">They can apply from their profile after signing up, or you can add them again.</p>
          <div className="flex justify-end">
            <button type="button" className={primary} onClick={onClose}>Done</button>
          </div>
        </div>
      ) : (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          start(async () => {
            const result = await addStaff(companyId, found);
            if (result.error) return setError(result.error);
            if (result.missing?.length) return setMissing(result.missing);
            onClose();
          });
        }}
        className="space-y-3"
      >
        <label className="block space-y-1">
          <span>Paste emails</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} placeholder="One per line, or separated by commas" className="w-full rounded-md border px-3 py-2" />
        </label>
        <label className="block space-y-1">
          <span>Or upload a CSV file</span>
          <input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={(e) => upload(e.target)} className="block w-full text-sm" />
        </label>
        <p role="status" className="text-sm opacity-70">{found.length} {found.length === 1 ? "email" : "emails"} found</p>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" className={plain} onClick={onClose}>Cancel</button>
          <button disabled={busy || !found.length} className={primary}>{busy ? "Adding…" : "Add emails"}</button>
        </div>
      </form>
      )}
    </Popup>
  );
}

export function CompanyView({ company, mayEdit, mayMembers }: { company: Company; mayEdit: boolean; mayMembers: boolean }) {
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<{ label: string; run: () => Promise<{ error?: string }> } | null>(null);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  function act(run: () => Promise<{ error?: string }>) {
    setError("");
    start(async () => {
      setError((await run()).error ?? "");
    });
  }

  const group = (title: string, status: string, empty?: string) => {
    const people = company.members.filter((m) => m.status === status);
    if (!people.length && !empty) return null;
    return (
      <section>
        <h3 className="font-semibold">{title} ({people.length})</h3>
        {!people.length && <p className="text-sm opacity-70">{empty}</p>}
        <ul>
          {people.map((m) => (
            <li key={m.userId} className={row}>
              <span className="min-w-0 break-words">
                <span className="block">{m.name}</span>
                <span className="block text-sm opacity-70">{[m.email, m.phone].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="flex gap-2">
                {!mayMembers ? null : status === "pending" ? (
                  <>
                    <button type="button" disabled={busy} className={primary} onClick={() => act(() => setMemberStatus(company.id, m.userId, "approved"))}>Approve</button>
                    <button type="button" disabled={busy} className={plain} onClick={() => act(() => setMemberStatus(company.id, m.userId, "rejected"))}>Reject</button>
                  </>
                ) : (
                  <button type="button" disabled={busy} className={plain} onClick={() => setRemoving({ label: m.name, run: () => removeMember(company.id, m.userId) })}>Remove</button>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>
    );
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
        <Link href="/admin/discounts?tab=companies" className="inline-block py-2 underline">← All companies</Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="min-w-0 break-words text-2xl font-semibold">{company.name}</h1>
          {mayMembers && <button type="button" className={`${primary} ml-auto`} onClick={() => setAdding(true)}>Add staff by email</button>}
        </div>
        <div className="flex items-center justify-between gap-3">
          <p>{company.percent}% off food{company.active ? "" : " (off)"}</p>
          {mayEdit && <button type="button" className={plain} onClick={() => setEditing(true)}>Edit</button>}
        </div>
        <Tabs
          tabs={[
            {
              id: "active",
              label: `Active (${company.members.filter((m) => m.status === "approved").length})`,
              content: group("Active staff", "approved", "No active staff yet."),
            },
            {
              id: "pending",
              label: `Pending (${company.members.filter((m) => m.status === "pending").length})`,
              content: (
                <>
                  {group("Waiting for approval", "pending", "No one is waiting for approval.")}
                  {group("Rejected", "rejected")}
                </>
              ),
            },
          ]}
        />

        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

      {adding && <EmailForm companyId={company.id} onClose={() => setAdding(false)} />}

      {editing && <CompanyForm company={company} onClose={() => setEditing(false)} />}

      {removing && (
        <Popup title="Are you sure you want to remove this?" onClose={() => setRemoving(null)}>
          <p className="break-words text-sm">{removing.label} will lose the {company.name} discount.</p>
          <div className="flex justify-end gap-3">
            <button type="button" className={plain} onClick={() => setRemoving(null)}>Cancel</button>
            <button
              type="button"
              disabled={busy}
              className="h-11 rounded-md bg-red-600 px-4 font-semibold text-white disabled:opacity-50"
              onClick={() => {
                act(removing.run);
                setRemoving(null);
              }}
            >
              Remove
            </button>
          </div>
        </Popup>
      )}
    </div>
  );
}

export function Companies({ companies, mayEdit }: { companies: Company[]; mayEdit: boolean }) {
  const [adding, setAdding] = useState(false);

  return (
    <section className="space-y-3">
      {mayEdit && <button type="button" className={primary} onClick={() => setAdding(true)}>Add company</button>}
      {!companies.length && <p className="text-sm opacity-70">No companies yet.</p>}
      <ul>
        {companies.map((c) => {
          const active = c.members.filter((m) => m.status === "approved").length;
          const waiting = c.members.filter((m) => m.status === "pending").length;
          return (
            <li key={c.id} className={row}>
              <span className="min-w-0 break-words">
                <span className="block font-semibold">{c.name}</span>
                <span className="block text-sm opacity-70">
                  {c.percent}% off{c.active ? "" : " (off)"} · {active} active · {waiting} waiting
                </span>
              </span>
              <Link href={`/admin/discounts/${c.id}`} className={`${plain} inline-flex items-center`} aria-label={`View ${c.name}`}>View</Link>
            </li>
          );
        })}
      </ul>
      {adding && <CompanyForm onClose={() => setAdding(false)} />}
    </section>
  );
}
