"use client";

import { useActionState, useState, type ReactNode } from "react";
import { Tabs } from "@/components/tabs";
import { createStaff, updateUser, type EditState, type StaffState } from "./actions";

export type User = {
  id: string;
  full_name: string | null;
  username: string | null;
  phone: string | null;
  roles: string[];
  email: string;
  joined: string | null;
  lastSignIn: string | null;
  temporary: boolean;
};

const field = "h-11 w-full rounded-md border px-3";
export type RoleChoice = { id: string; name: string; assignable: boolean };
type May = { create: boolean; edit: boolean; roles: boolean };

const roleNames = (user: User, roles: RoleChoice[]) => roles.filter((r) => user.roles.includes(r.id)).map((r) => r.name).join(", ");

// One box per role. Roles the viewer may not give are shown but locked, and still sent so they are kept.
function RoleBoxes({ roles, chosen, locked }: { roles: RoleChoice[]; chosen: string[]; locked?: boolean }) {
  return (
    <fieldset className="space-y-1">
      <legend>Roles</legend>
      {roles.map((r) => {
        const off = locked || !r.assignable;
        return (
          <label key={r.id} className="flex items-center gap-2 capitalize">
            <input type="checkbox" name={off ? undefined : "role"} value={r.id} defaultChecked={chosen.includes(r.id)} disabled={off} className="size-5" />
            {r.name}
            {off && chosen.includes(r.id) && <input type="hidden" name="role" value={r.id} />}
          </label>
        );
      })}
    </fieldset>
  );
}
const primary = "h-11 rounded-md bg-primary px-4 font-semibold text-background disabled:opacity-50";
const plain = "h-11 rounded-md border px-4";
const iconButton = "flex h-11 w-11 items-center justify-center rounded-md border";

const EYE = "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6";
const PEN = "M4 20h4L19 9l-4-4L4 16zM13 7l4 4";

const nameOf = (u: User) => u.full_name || "No name yet";
const date = (value: string | null) =>
  value ? new Date(value).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "Africa/Lagos" }) : "Never";

type Open = { mode: "view" | "edit"; id: string } | { mode: "new" } | null;

export function UsersView({ users, myId, roles, may }: { users: User[]; myId: string; roles: RoleChoice[]; may: May }) {
  const canOpenEdit = may.edit || may.roles;
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Open>(null);

  const q = search.trim().toLowerCase();
  const found = users.filter((u) => `${u.full_name ?? ""} ${u.username ?? ""} ${u.email} ${u.phone ?? ""}`.toLowerCase().includes(q));
  // Someone with both kinds of role is listed under both tabs.
  const staff = found.filter((u) => !u.roles.length || u.roles.some((r) => r !== "customer"));
  const customers = found.filter((u) => u.roles.includes("customer"));
  const selected = open && open.mode !== "new" ? users.find((u) => u.id === open.id) : undefined;
  const close = () => setOpen(null);

  const list = (rows: User[]) =>
    rows.length ? (
      <ul>
        {rows.map((u) => (
          <li key={u.id} className="flex items-center justify-between gap-3 border-b py-3">
            <span className="min-w-0 break-words">
              <span className="block font-semibold">{nameOf(u)}{u.id === myId && " (you)"}</span>
              <span className="block text-sm opacity-70">{u.email}</span>
              <span className="block text-sm opacity-70">{roleNames(u, roles)}</span>
            </span>
            <span className="flex shrink-0 gap-2">
              <IconButton label={`View ${nameOf(u)}`} path={EYE} onClick={() => setOpen({ mode: "view", id: u.id })} />
              {canOpenEdit && <IconButton label={`Edit ${nameOf(u)}`} path={PEN} onClick={() => setOpen({ mode: "edit", id: u.id })} />}
            </span>
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-sm opacity-70">No one found.</p>
    );

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-2xl font-semibold">Users</h1>
      <div className="flex gap-3">
        <input type="search" aria-label="Search users" placeholder="Search name, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} className={field} />
        {may.create && <button type="button" className={`${primary} shrink-0`} onClick={() => setOpen({ mode: "new" })}>New staff</button>}
      </div>
      <Tabs
        tabs={[
          { id: "staff", label: `Staff (${staff.length})`, content: list(staff) },
          { id: "customers", label: `Customers (${customers.length})`, content: list(customers) },
        ]}
      />
      {open?.mode === "new" && <NewStaffDialog roles={roles} onClose={close} />}
      {open?.mode === "view" && selected && (
        <ViewDialog user={selected} roles={roles} onClose={close} onEdit={canOpenEdit ? () => setOpen({ mode: "edit", id: selected.id }) : undefined} />
      )}
      {open?.mode === "edit" && selected && <EditDialog user={selected} roles={roles} may={may} isMe={selected.id === myId} onClose={close} />}
    </div>
  );
}

function IconButton({ label, path, onClick }: { label: string; path: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} className={iconButton} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={path} />
      </svg>
    </button>
  );
}

// Mounted only while open, so its contents start fresh each time.
function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onClose={onClose}
      aria-label={title}
      className="m-auto w-[calc(100%-2rem)] max-w-sm space-y-4 rounded-xl border bg-surface p-4 text-foreground backdrop:bg-black/60"
    >
      <h2 className="font-display text-xl">{title}</h2>
      {children}
    </dialog>
  );
}

function ViewDialog({ user, roles, onClose, onEdit }: { user: User; roles: RoleChoice[]; onClose: () => void; onEdit?: () => void }) {
  const details = [
    ["Full name", nameOf(user)],
    ["Username", user.username || "Not set"],
    ["Email", user.email],
    ["Phone number", user.phone || "Not set"],
    ["Roles", roleNames(user, roles)],
    ["Joined", date(user.joined)],
    ["Last sign in", date(user.lastSignIn)],
    ["Password", user.temporary ? "Temporary, not changed yet" : "Set"],
  ];

  return (
    <Dialog title="User details" onClose={onClose}>
      <dl className="space-y-2">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm opacity-70">{label}</dt>
            <dd className="break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex justify-end gap-3">
        <button type="button" className={plain} onClick={onClose}>Close</button>
        {onEdit && <button type="button" className={primary} onClick={onEdit}>Edit</button>}
      </div>
    </Dialog>
  );
}

function Input({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block space-y-1">
      <span>{label}</span>
      <input autoComplete="off" {...props} className={field} />
    </label>
  );
}

function EditDialog({ user, roles, may, isMe, onClose }: { user: User; roles: RoleChoice[]; may: May; isMe: boolean; onClose: () => void }) {
  const [state, action, pending] = useActionState<EditState, FormData>(updateUser.bind(null, user.id), {});
  const v = state.values ?? { full_name: user.full_name ?? "", username: user.username ?? "", email: user.email, phone: user.phone ?? "", roles: user.roles };

  return (
    <Dialog title="Edit user" onClose={onClose}>
      <form action={action} className="space-y-3">
        <Input label="Full name" name="full_name" required disabled={!may.edit} defaultValue={v.full_name} />
        <Input label="Username" name="username" disabled={!may.edit} defaultValue={v.username} />
        <Input label="Email" name="email" type="email" required disabled={!may.edit} defaultValue={v.email} />
        <Input label="Phone number" name="phone" type="tel" required disabled={!may.edit} defaultValue={v.phone} />
        {/* The key re-applies the chosen roles after React resets the form. */}
        <RoleBoxes key={v.roles.join()} roles={roles} chosen={v.roles} locked={isMe || !may.roles} />
        {state.error && <p role="alert" className="text-sm text-red-400">{state.error}</p>}
        {state.saved && <p role="status" className="text-sm">Saved.</p>}
        <div className="flex justify-end gap-3">
          <button type="button" className={plain} onClick={onClose}>Close</button>
          <button disabled={pending} className={primary}>{pending ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function NewStaffDialog({ roles, onClose }: { roles: RoleChoice[]; onClose: () => void }) {
  const [state, action, pending] = useActionState<StaffState, FormData>(createStaff, {});
  const [copied, setCopied] = useState(false);
  const made = state.created;

  if (made) {
    return (
      <Dialog title="Account created" onClose={onClose}>
        <p className="text-sm">Give {made.name} these sign-in details. The password is only shown now.</p>
        <p className="break-all">{made.email}</p>
        <p className="rounded-md border p-3 text-center font-mono text-xl tracking-wider">{made.password}</p>
        <div className="flex justify-end gap-3">
          <button type="button" className={plain} onClick={onClose}>Done</button>
          <button type="button" className={primary} onClick={() => navigator.clipboard.writeText(`${made.email}\n${made.password}`).then(() => setCopied(true))}>
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title="New staff" onClose={onClose}>
      <form action={action} className="space-y-3">
        <Input label="Full name" name="full_name" required defaultValue={state.values?.full_name} />
        <Input label="Email" name="email" type="email" required defaultValue={state.values?.email} />
        <Input label="Phone number" name="phone" type="tel" required defaultValue={state.values?.phone} />
        <RoleBoxes key={state.values?.roles.join()} roles={roles} chosen={state.values?.roles ?? []} />
        <p className="text-sm opacity-70">A temporary password is created for them.</p>
        {state.error && <p role="alert" className="text-sm text-red-400">{state.error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" className={plain} onClick={onClose}>Close</button>
          <button disabled={pending} className={primary}>{pending ? "Creating…" : "Create account"}</button>
        </div>
      </form>
    </Dialog>
  );
}
