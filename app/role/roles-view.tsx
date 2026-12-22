"use client";

import { useState, useTransition } from "react";
import { Popup } from "@/app/admin/discounts/companies";
import { complete, PAGES, type Permission } from "@/lib/permissions";
import type { RoleRow } from "@/lib/role-data";
import { deleteRole, saveRole } from "./actions";

const primary = "h-11 rounded-md bg-primary px-4 font-semibold text-background disabled:opacity-50";
const plain = "h-11 rounded-md border px-4 disabled:opacity-40";

type Props = { roles: RoleRow[]; mine: Permission[]; isAdmin: boolean; manage: boolean };

export function RolesView({ roles, mine, isAdmin, manage }: Props) {
  // "new" for a new role, or the id of the one being looked at.
  const [open, setOpen] = useState<string | null>(null);
  const selected = roles.find((r) => r.id === open);
  const close = () => setOpen(null);

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Roles</h1>
        {manage && <button type="button" className={primary} onClick={() => setOpen("new")}>New role</button>}
      </div>
      <ul>
        {roles.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 border-b py-3">
            <span className="min-w-0 break-words">
              <span className="block font-semibold capitalize">{r.name}</span>
              <span className="block text-sm opacity-70">
                {r.id === "admin" ? "Full access" : `${r.permissions.length} permissions`} · {r.users} {r.users === 1 ? "person" : "people"}
              </span>
            </span>
            <button type="button" className={plain} onClick={() => setOpen(r.id)} aria-label={`Open ${r.name}`}>
              {manage && r.id !== "admin" ? "Edit" : "View"}
            </button>
          </li>
        ))}
      </ul>
      {open && (open === "new" || selected) && (
        <RoleForm key={open} role={selected} mine={mine} isAdmin={isAdmin} editable={manage && open !== "admin"} onClose={close} />
      )}
    </div>
  );
}

function RoleForm({ role, mine, isAdmin, editable, onClose }: { role?: RoleRow; mine: Permission[]; isAdmin: boolean; editable: boolean; onClose: () => void }) {
  const [name, setName] = useState(role?.name ?? "");
  const [chosen, setChosen] = useState<Permission[]>(role?.permissions ?? []);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  // Ticking adds what it needs; unticking also removes whatever needed it.
  const toggle = (key: Permission) =>
    setChosen((list) => (list.includes(key) ? list.filter((p) => p !== key && !complete([p]).includes(key)) : complete([...list, key])));

  const run = (action: () => Promise<{ error?: string }>) => {
    setError("");
    start(async () => {
      const result = await action();
      if (result.error) return setError(result.error);
      onClose();
    });
  };

  return (
    <Popup title={role ? (editable ? "Edit role" : "Role") : "New role"} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(() => saveRole(role?.id ?? null, name, chosen));
        }}
        className="space-y-4"
      >
        <label className="block space-y-1">
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={40} disabled={!editable || role?.builtIn} className="h-11 w-full rounded-md border px-3 disabled:opacity-60" />
        </label>
        <div className="max-h-[50dvh] space-y-4 overflow-y-auto">
          {PAGES.map((page) => (
            <fieldset key={page.page} className="rounded-md border p-3">
              <legend className="px-1 font-semibold">{page.page}</legend>
              {page.tabs.map((group, i) => (
                <div key={i}>
                  {"tab" in group && <p className="mt-2 text-sm opacity-70">{group.tab === "Both tabs" ? group.tab : `${group.tab} tab`}</p>}
                  {group.permissions.map((p) => (
                    <label key={p.key} className="flex items-center gap-2 py-1">
                      <input type="checkbox" className="size-5" checked={chosen.includes(p.key)} disabled={!editable || (!isAdmin && !mine.includes(p.key))} onChange={() => toggle(p.key)} />
                      {p.label}
                    </label>
                  ))}
                </div>
              ))}
            </fieldset>
          ))}
        </div>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          {editable && role && !role.builtIn && (
            <button
              type="button"
              disabled={busy}
              className="mr-auto h-11 rounded-md bg-red-600 px-4 font-semibold text-white disabled:opacity-50"
              onClick={() => (confirming ? run(() => deleteRole(role.id)) : setConfirming(true))}
            >
              {confirming ? `Yes, remove from ${role.users}` : "Delete"}
            </button>
          )}
          <button type="button" className={plain} onClick={onClose}>Close</button>
          {editable && <button disabled={busy} className={primary}>{busy ? "Saving…" : "Save role"}</button>}
        </div>
      </form>
    </Popup>
  );
}
