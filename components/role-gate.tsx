import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { FoodLoader } from "@/components/food-loader";
import { AppNav } from "@/components/app-nav";
import { FlyerFrame } from "@/components/flyer-frame";
import { requirePermission, requireSignedIn } from "@/lib/auth";
import type { Permission } from "@/lib/permissions";
import { signOut } from "@/app/(auth)/actions";

type Props = { any?: [Permission, ...Permission[]]; children: ReactNode };

// Guards a section; each page checks again, as layouts do not rerun on every visit.
// The check sits inside Suspense because cacheComponents is on.
export function RoleGate(props: Props) {
  return (
    <Suspense fallback={<FoodLoader />}>
      <Guarded {...props} />
    </Suspense>
  );
}

async function Guarded({ any, children }: Props) {
  const profile = await (any ? requirePermission(...any) : requireSignedIn());

  return (
    <>
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b bg-surface px-4">
        <Image src="/logo.png" alt="ChopWella" width={609} height={380} priority className="h-12 w-auto" />
        <form action={signOut} className="flex items-center gap-3 text-sm">
          <Link href="/profile" className="max-w-[9rem] truncate">{profile.full_name}</Link>
          <button className="underline">Sign out</button>
        </form>
      </header>
      <FlyerFrame />
      <div className="md:flex">
        <AppNav permissions={profile.permissions} />
        <main className="mx-auto w-full min-w-0 max-w-5xl px-5 pb-[calc(6rem+var(--badge-space,0px))] pt-6 md:p-4 md:pb-8">{children}</main>
      </div>
    </>
  );
}
