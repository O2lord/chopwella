import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { FlyerFrame } from "@/components/flyer-frame";
import { getProfile } from "@/lib/auth";
import { getTodayMenu } from "@/lib/menu";
import { photoUrl } from "@/lib/photos";
import { can, homeFor } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import logo from "@/public/logo.png";

const primary = "inline-flex h-12 items-center rounded-md bg-primary px-6 font-semibold text-background";
const plain = "inline-flex h-12 items-center rounded-md border px-6";

const STEPS = [
  ["Make your plate", "Pick from what the kitchen is cooking today and drop a pin where you are."],
  ["Pay by transfer", "You get an account number for your order. Send the exact amount."],
  ["Meet your rider", "Follow the order as it is cooked and sent out, then confirm when it reaches you."],
];

export default function Home() {
  return (
    <>
      <FlyerFrame full />
      <div className="mx-auto w-full max-w-5xl px-6 py-6 md:px-20 md:py-10">
        <header className="flex items-center justify-between gap-4">
          <Image src={logo} alt="Chopwella" priority className="h-14 w-auto md:h-16" />
          <Suspense>
            <HeaderLink />
          </Suspense>
        </header>

        <main className="space-y-16 py-10 md:py-14">
          <div className="grid gap-10 md:grid-cols-[1fr_1.1fr] md:items-start">
            <section className="space-y-5 md:sticky md:top-10">
              <h1 className="text-5xl font-extrabold leading-none text-primary md:text-7xl">Make your plate</h1>
              <p className="max-w-sm text-lg">Hot food from the Chopwella kitchen, brought to your door.</p>
              <Suspense fallback={<div className="h-12" />}>
                <HeroLinks />
              </Suspense>
            </section>

            <section aria-labelledby="today" className="menu-box space-y-4">
              <h2 id="today" className="ribbon text-2xl">Today’s menu</h2>
              <Suspense fallback={<p>Loading today’s menu…</p>}>
                <Today />
              </Suspense>
            </section>
          </div>

          <section aria-labelledby="how">
            <h2 id="how" className="font-display text-3xl">How an order works</h2>
            <ol className="mt-5 grid gap-6 md:grid-cols-3">
              {STEPS.map(([title, text], i) => (
                <li key={title} className="border-t-2 border-primary pt-3">
                  <h3 className="font-display text-xl">{i + 1}. {title}</h3>
                  <p className="opacity-80">{text}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className="flex flex-wrap items-center justify-between gap-4 border-y py-6">
            <div>
              <h2 className="font-display text-2xl">Eat here often?</h2>
              <p className="opacity-80">Set up a meal plan and choose your food for the days ahead.</p>
            </div>
            <Link href="/plan" className={plain}>Plan your meals</Link>
          </section>
        </main>
      </div>
    </>
  );
}

// Signed-in people are not asked to register, and only those who can order are invited to.
async function HeroLinks() {
  const profile = await getProfile();
  if (profile && !can(profile, "menu.view")) return null;
  return (
    <div className="flex flex-wrap gap-3">
      {!profile && <Link href="/register" className={primary}>Create an account</Link>}
      <Link href="/menu" className={profile ? primary : plain}>Order now</Link>
    </div>
  );
}

async function HeaderLink() {
  const profile = await getProfile();
  return profile ? (
    <Link href={homeFor(profile)} className={plain}>Open my account</Link>
  ) : (
    <Link href="/login" className={plain}>Sign in</Link>
  );
}

// Visitors are signed out, and the database only shows the menu to signed-in people,
// so this reads with the server key. Only names, photos and prices reach the page.
async function Today() {
  const { open, items } = await getTodayMenu(createAdminClient());
  const today = items.filter((i) => i.available && i.variants.length);
  if (!today.length) return <p>{open ? "Today’s menu is not up yet. Check back soon." : "The kitchen is closed right now."}</p>;

  return (
    <>
      {!open && <p className="text-primary">The kitchen is closed right now. This is today’s menu.</p>}
      {[...new Set(today.map((i) => i.category))].map((category) => (
        <div key={category}>
          <h3 className="font-display text-xl text-primary">{category}</h3>
          <ul>
            {today.filter((i) => i.category === category).map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-2">
                {item.imagePath && <img src={photoUrl(item.imagePath)} alt="" className="size-12 rounded-md object-cover" />}
                <span className="min-w-0 flex-1">{item.name}</span>
                <span className="whitespace-nowrap font-semibold">
                  {item.variants.length > 1 && "from "}₦{item.variants[0].price.toLocaleString("en-NG")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
