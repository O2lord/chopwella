"use client";

import { useState, useTransition } from "react";
import { claimCompany } from "./actions";

type Company = { id: number; name: string; discount_percent: number };
type Claim = { company_id: number; status: string };

const statusText: Record<string, string> = {
  pending: "Waiting for approval",
  approved: "Approved",
  rejected: "Not approved",
};

export function CompanyClaim({ companies, claims }: { companies: Company[]; claims: Claim[] }) {
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  const term = search.trim().toLowerCase();
  const mine = companies.flatMap((c) => {
    const claim = claims.find((m) => m.company_id === c.id);
    return claim ? [{ ...c, status: claim.status }] : [];
  });
  const matches = term
    ? companies.filter((c) => c.name.toLowerCase().includes(term) && !mine.some((m) => m.id === c.id))
    : [];
  const alreadyAdded = mine.some((c) => c.name.toLowerCase().includes(term));

  function add(id: number) {
    setError("");
    start(async () => {
      const result = await claimCompany(id);
      if (result.error) return setError(result.error);
      setSearch("");
    });
  }

  return (
    <section className="space-y-4">
      <label className="block space-y-1">
        <span>Find your company</span>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Type your company name"
          autoComplete="off"
          className="h-11 w-full rounded-md border px-3"
        />
      </label>

      {matches.length > 0 && (
        <ul>
          {matches.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 border-b py-2">
              <span className="min-w-0 break-words">
                <span className="block font-semibold">{c.name}</span>
                <span className="block text-sm opacity-70">{c.discount_percent}% off food</span>
              </span>
              <button type="button" disabled={busy} onClick={() => add(c.id)} className="h-11 rounded-md border px-4 disabled:opacity-40">
                Add
              </button>
            </li>
          ))}
        </ul>
      )}
      {term && !matches.length && !alreadyAdded && <p className="text-sm opacity-70">No company found with that name.</p>}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

      {mine.length > 0 && (
        <div>
          <h2 className="font-semibold">Your company</h2>
          <ul>
            {mine.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 border-b py-2">
                <span className="min-w-0 break-words">
                  <span className="block">{c.name}</span>
                  <span className="block text-sm opacity-70">{c.discount_percent}% off food</span>
                </span>
                <span className="text-sm">{statusText[c.status] ?? c.status}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-sm opacity-70">The discount applies after your company membership is approved.</p>
    </section>
  );
}
