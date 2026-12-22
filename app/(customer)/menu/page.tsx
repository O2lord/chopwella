import { Suspense } from "react";
import { FoodLoader } from "@/components/food-loader";
import { LiveRefresh } from "@/components/live-refresh";
import { requirePermission } from "@/lib/auth";
import { getTodayMenu } from "@/lib/menu";
import { photoUrl } from "@/lib/photos";
import { MenuBrowser } from "./menu-browser";

// The menu is read on each request, so it streams in behind the loader.
export default function MenuPage() {
  return (
    <Suspense fallback={<FoodLoader />}>
      <Menu />
    </Suspense>
  );
}

async function Menu() {
  await requirePermission("menu.view");
  const { open, items } = await getTodayMenu();
  const today = items
    .filter((item) => item.available && item.variants.length)
    .map((item) => ({ ...item, image: item.imagePath ? photoUrl(item.imagePath) : null }));

  return (
    <>
      <LiveRefresh />
      <div className={`mb-3 text-center ${today.length ? "md:hidden" : ""}`}>
        <h1 className="text-4xl font-extrabold text-primary sm:text-5xl">Today’s menu</h1>
        <p className="text-lg">Make your plate</p>
      </div>
      {today.length === 0 ? (
        <p className="mt-6">{open ? "Nothing is on the menu yet." : <strong className="text-2xl text-primary">Kitchen closed</strong>}</p>
      ) : (
        <MenuBrowser items={today} open={open} />
      )}
    </>
  );
}
