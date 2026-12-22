"use client";

import { useEffect, useState, useTransition } from "react";
import { Combobox } from "@/components/combobox";
import { TotalRows } from "@/components/credit-summary";
import { splitCredit } from "@/lib/credit";
import { planDates } from "@/lib/plan";
import { quoteFee } from "../checkout/actions";
import type { Saved } from "../checkout/location-dialog";
import { savePlan } from "./actions";

type Food = { id: number; itemId: number; item: string; variant: string; name: string; price: number; main: boolean; image: string | null };

const STEPS = ["Your plan", "Pick meals", "Preview"];

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dayLabel = new Intl.DateTimeFormat("en-NG", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const field = "mt-1 block w-full rounded-md border p-2";

export function PlanBuilder({ foods, saved, discountPercent, start, credit }: { foods: Food[]; saved: Saved[]; discountPercent: number; start: string; credit: number }) {
  const [name, setName] = useState("");
  const [step, setStep] = useState(0);
  const [monthly, setMonthly] = useState(false);
  const [count, setCount] = useState(1);
  const [weekdays, setWeekdays] = useState([1, 2, 3, 4, 5]);
  const [meals, setMeals] = useState(1);
  const [times, setTimes] = useState(["13:00", "19:00"]);
  const [addressId, setAddressId] = useState<Saved["id"] | undefined>(saved[0]?.id);
  const [budget, setBudget] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  // Only meals the user changed are kept; the rest follow the automatic rotation.
  const [changed, setChanged] = useState<Record<string, number[]>>({});

  const address = saved.find((s) => s.id === addressId);
  const [quote, setQuote] = useState<{ id?: Saved["id"]; fee: number | null }>({ fee: null });
  useEffect(() => {
    if (!address) return;
    let stale = false;
    quoteFee(address.lat, address.lng).then((fee) => { if (!stale) setQuote({ id: address.id, fee }); });
    return () => { stale = true; };
  }, [address]);
  const fee = address && quote.id === address.id ? quote.fee : null;

  const byId = new Map(foods.map((f) => [f.id, f]));
  const mains = picked.filter((id) => byId.get(id)?.main);
  const extras = picked.filter((id) => byId.get(id) && !byId.get(id)!.main);

  // A monthly plan is four weeks.
  const dates = planDates(start, count * (monthly ? 4 : 1), weekdays);
  const days = dates.map((date, d) => ({
    date,
    meals: Array.from({ length: meals }, (_, m) => {
      const n = d * meals + m;
      const key = `${date}-${m}`;
      const auto = [mains, extras].filter((list) => list.length).map((list) => list[n % list.length]);
      return { key, label: meals === 1 ? "Meal" : m === 0 ? "Lunch" : "Dinner", items: (changed[key] ?? auto).filter((id) => byId.has(id)) };
    }),
  }));

  const allMeals = days.flatMap((d) => d.meals).filter((m) => m.items.length);
  const food = allMeals.flatMap((m) => m.items).reduce((sum, id) => sum + byId.get(id)!.price, 0);
  const discount = Math.floor((food * discountPercent) / 100);
  const delivery = (fee ?? 0) * allMeals.length;
  const total = food - discount + delivery;
  // The budget is for money paid now, so credit counts towards it.
  const left = Number(budget) - splitCredit(credit, total).due;
  const [fitted, setFitted] = useState<{ before: Record<string, number[]>; budget: string; meals?: number; after: Record<string, number[]>; note: string }>();
  const [error, setError] = useState("");
  const [pending, startSaving] = useTransition();
  const overBudget = Number(budget) > 0 && left < 0;
  const [confirming, setConfirming] = useState(false);

  const price = (id: number) => byId.get(id)!.price;
  const smallest = (id: number) => foods.filter((f) => f.itemId === byId.get(id)!.itemId).reduce((a, b) => (b.price < a.price ? b : a)).id;
  // What would be paid now for these meals.
  const due = (list: number[][]) => {
    const used = list.filter((items) => items.length);
    const cost = used.flat().reduce((sum, id) => sum + price(id), 0);
    return splitCredit(credit, cost - Math.floor((cost * discountPercent) / 100) + (fee ?? 0) * used.length).due;
  };
  const show = (date: string) => dayLabel.format(new Date(`${date}T00:00:00Z`));

  // Keeps the meals already chosen and gives each empty one the smallest size of a picked food, in turn.
  const slots = days.flatMap((d) => d.meals);
  // The lowest-priced mains on the whole menu, not only the ones picked.
  const staples = foods.some((f) => f.main) ? foods.filter((f) => f.main) : foods;
  const lowest = Math.min(...staples.map((f) => f.price));
  const pool = staples.filter((f) => f.price === lowest).map((f) => f.id);
  const daily = dates.map((_, i) => [pool[i % pool.length]]);
  let turn = 0;
  const filled = slots.map((m) => (m.items.length || !pool.length ? m.items : [pool[turn++ % pool.length]]));
  const extra = Math.max(0, due(filled) - Number(budget));
  const span = monthly && count === 1 ? "the whole month" : "the whole plan";

  function fillAll() {
    const next = { ...changed };
    slots.forEach((meal, i) => (next[meal.key] = filled[i]));
    setFitted({ before: changed, budget, after: next, note: `All ${slots.length} meals are filled, up to ${show(dates[dates.length - 1])}.` });
    setError("");
    setChanged(next);
    setBudget(String(Number(budget) + extra));
  }

  // One delivery a day instead of two, so every date still has food for less.
  function onceADay() {
    const next: Record<string, number[]> = {};
    dates.forEach((date, i) => (next[`${date}-0`] = daily[i]));
    setFitted({ before: changed, budget, meals, after: next, note: `One meal a day, every day up to ${show(dates[dates.length - 1])}.` });
    setError("");
    setMeals(1);
    setChanged(next);
    setBudget(String(Math.max(Number(budget), due(daily))));
  }

  // Changes as little as it can: smaller sizes, then one food a meal, then a shorter plan.
  function fit() {
    const fits = (list: number[][]) => due(list) <= Number(budget);

    let plan = allMeals.map((m) => m.items.map(smallest));
    if (!fits(plan)) {
      plan = plan.map((items) => {
        const main = items.filter((id) => byId.get(id)!.main);
        return [(main.length ? main : items).reduce((a, b) => (price(b) < price(a) ? b : a))];
      });
    }
    if (!fits(plan)) plan = plan.map((items, i) => (price(items[0]) > lowest ? [pool[i % pool.length]] : items));
    let kept = plan.length;
    while (kept && !fits(plan.slice(0, kept))) kept--;
    if (!kept) return setError(`${naira(Number(budget))} is not enough for one meal with delivery. It needs at least ${naira(due(plan.slice(0, 1)))}.`);

    const next = { ...changed };
    allMeals.forEach((meal, i) => (next[meal.key] = i < kept ? plan[i] : []));
    const last = days.findLast((d) => d.meals.some((m) => m.key === allMeals[kept - 1].key))!.date;
    setError("");
    setChanged(next);
    setFitted({ before: changed, budget, after: next, note: `Adjusted to ${kept} of ${slots.length} meals, up to ${show(last)}.` });
  }

  function pay() {
    setError("");
    startSaving(async () => {
      const result = await savePlan(
        name.trim(),
        days.flatMap((d) => d.meals.flatMap((meal, slot) => (meal.items.length ? [{ date: d.date, slot, time: times[slot], items: meal.items }] : []))),
        addressId!,
      );
      if (result?.error) setError(result.error);
    });
  }

  // One card per food, with a button for each size.
  const cards = [...foods.reduce((map, f) => map.set(f.itemId, [...(map.get(f.itemId) ?? []), f]), new Map<number, Food[]>()).values()];
  const ready = step === 0 ? dates.length > 0 && name.trim().length > 0 : picked.length > 0;
  const go = (next: number) => {
    setStep(next);
    window.scrollTo(0, 0);
  };

  const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  const chip = (on: boolean) => `h-11 rounded-md border px-4 ${on ? "bg-primary font-semibold text-background" : ""}`;

  return (
    <div className="space-y-8 px-4">
      <h1 className="break-words text-2xl font-semibold">{name.trim() || "Create plan"}</h1>
      <ol className="flex gap-2 text-sm">
        {STEPS.map((name, i) => (
          <li key={name} aria-current={i === step ? "step" : undefined} className={`flex-1 border-b-4 pb-1 ${i <= step ? "border-primary font-semibold" : "opacity-50"}`}>
            {i + 1}. {name}
          </li>
        ))}
      </ol>

      {step === 0 && <section className="space-y-3">
        <label className="block">
          Name your plan
          <input maxLength={40} placeholder="Work lunches" className={field} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={chip(!monthly)} aria-pressed={!monthly} onClick={() => setMonthly(false)}>Weekly</button>
          <button type="button" className={chip(monthly)} aria-pressed={monthly} onClick={() => setMonthly(true)}>Monthly</button>
        </div>
        <div>
          How many {monthly ? "months (4 weeks each)" : "weeks"}
          <Combobox className="mt-1" label={monthly ? "How many months" : "How many weeks"} options={[1, 2, 3].map((n) => ({ id: n, name: String(n) }))} value={count} onChange={setCount} />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Delivery days">
          {DAYS.map((name, i) => (
            <button key={name} type="button" className={chip(weekdays.includes(i))} aria-pressed={weekdays.includes(i)} onClick={() => setWeekdays(toggle(weekdays, i))}>{name}</button>
          ))}
        </div>
        <div className="flex gap-2">
          {[1, 2].map((n) => (
            <button key={n} type="button" className={chip(meals === n)} aria-pressed={meals === n} onClick={() => setMeals(n)}>{n} meal{n > 1 ? "s" : ""} a day</button>
          ))}
        </div>
        {times.slice(0, meals).map((time, m) => (
          <label key={m} className="block">
            {meals === 1 ? "Delivery time" : m === 0 ? "Lunch time" : "Dinner time"}
            <input type="time" className={field} value={time} onChange={(e) => setTimes(times.map((t, i) => (i === m ? e.target.value : t)))} />
          </label>
        ))}
        {saved.length ? (
          <div>
            Deliver to
            <Combobox className="mt-1" label="Deliver to" options={saved.map((s) => ({ id: s.id, name: s.name || s.landmark || "Saved location" }))} value={addressId} onChange={setAddressId} />
          </div>
        ) : (
          <p><a href="/profile" className="underline">Add a location</a> to see the delivery fee.</p>
        )}
        <label className="block">
          Your budget (₦)
          <input type="number" min={0} inputMode="numeric" className={field} value={budget} onChange={(e) => setBudget(e.target.value)} />
        </label>
      </section>}

      {step === 1 && <section>
        <h2 className="ribbon text-lg">Pick your meals</h2>
        {!foods.length && <p className="py-3">No foods are available for plans yet.</p>}
        <ul className="mt-3 grid grid-cols-2 gap-3">
          {cards.map((sizes) => (
            <li key={sizes[0].itemId} className={`overflow-hidden rounded-lg border ${sizes.some((f) => picked.includes(f.id)) ? "border-primary" : ""}`}>
              {sizes[0].image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={sizes[0].image} alt="" className="aspect-[4/3] w-full object-cover" />
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center bg-surface text-sm opacity-60">No photo</div>
              )}
              <div className="space-y-2 p-2">
                <p className="font-semibold">{sizes[0].item}</p>
                {sizes.map((f) => (
                  <button key={f.id} type="button" className={`w-full text-sm ${chip(picked.includes(f.id))}`} aria-pressed={picked.includes(f.id)} aria-label={`${f.name}, ${naira(f.price)}`} onClick={() => { setPicked(toggle(picked, f.id)); setChanged({}); }}>
                    {f.variant} · {naira(f.price)}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </section>}

      {step === 2 && (
        <section>
          <h2 className="ribbon text-lg">Your days</h2>
          {days.map((day) => (
            <div key={day.date} className="border-b py-3">
              <p className="font-semibold">{dayLabel.format(new Date(`${day.date}T00:00:00Z`))}</p>
              {day.meals.map((meal) => (
                <div key={meal.key} className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="w-14 text-sm opacity-70">{meal.label}</span>
                  {meal.items.map((id, i) => (
                    <button key={`${id}-${i}`} type="button" className="flex items-center gap-2 rounded-lg border p-1 pr-3 text-sm" aria-label={`Remove ${byId.get(id)!.name}`} onClick={() => setChanged({ ...changed, [meal.key]: meal.items.filter((_, j) => j !== i) })}>
                      {byId.get(id)!.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={byId.get(id)!.image!} alt="" className="h-14 w-16 shrink-0 rounded-md object-cover" />
                      ) : (
                        <span className="flex h-14 w-16 shrink-0 items-center justify-center rounded-md bg-surface text-xs opacity-60">No photo</span>
                      )}
                      <span className="text-left">{byId.get(id)!.name}</span>
                      <span aria-hidden="true">×</span>
                    </button>
                  ))}
                  <Combobox key={meal.items.length} className="w-40 text-sm" label={`Add food to ${meal.label}`} placeholder="+ Add" options={foods.map((f) => ({ id: f.id, name: `${f.name} · ${naira(f.price)}` }))} onChange={(id) => setChanged({ ...changed, [meal.key]: [...meal.items, id] })} />
                </div>
              ))}
            </div>
          ))}
        </section>
      )}

      {step === 2 && <section aria-live="polite">
        <p className="flex justify-between"><span>Food</span><span>{naira(food)}</span></p>
        {discount > 0 && <p className="flex justify-between"><span>Discount ({discountPercent}%)</span><span>−{naira(discount)}</span></p>}
        <p className="flex justify-between">
          <span>Delivery ({allMeals.length} deliveries)</span>
          <span>{fee === null ? "choose a location" : naira(delivery)}</span>
        </p>
        <TotalRows balance={allMeals.length && fee !== null ? credit : 0} total={total} before={food + delivery} />
        {Number(budget) > 0 && allMeals.length > 0 && fee !== null && (
          <p className="mt-3 rounded-md border p-3">
            {left >= 0
              ? `This fits your budget, with ${naira(left)} to spare.`
              : `This is ${naira(-left)} over your budget.`}
          </p>
        )}
        {Number(budget) > 0 && fee !== null && pool.length > 0 && allMeals.length < slots.length && (
          <div className="mt-3 space-y-3 rounded-md border border-primary p-3">
            <p>
              {extra > 0
                ? `${naira(Number(budget))} cannot cover all ${slots.length} meals. The cheapest food is ${naira(lowest)} and delivery is ${naira(fee)} a meal, so ${span} needs ${naira(Number(budget) + extra)}.`
                : `Your budget covers ${span}, all ${slots.length} meals.`}
            </p>
            <div className="flex gap-3">
              {meals === 2 && (
                <button type="button" onClick={onceADay} className="flex-1 rounded-md border px-4 py-2">Eat once a day, every day: {naira(due(daily))}</button>
              )}
              <button type="button" onClick={fillAll} className="flex-1 rounded-md border bg-primary px-4 py-2 font-semibold text-background">
                {extra > 0 ? `Add ${naira(extra)} and fill every day` : "Fill the empty days"}
              </button>
            </div>
          </div>
        )}
        {fitted?.after === changed && (
          <p className="mt-3 flex items-center justify-between gap-3">
            <span>{fitted.note}</span>
            <button type="button" className={chip(false)} onClick={() => { setChanged(fitted.before); setBudget(fitted.budget); if (fitted.meals) setMeals(fitted.meals); }}>Undo</button>
          </p>
        )}
        {error && <p role="alert" className="mt-3 rounded-md border border-brand p-3">{error}</p>}
        <div className="mt-3 flex gap-3">
          {overBudget && allMeals.length > 0 && fee !== null && (
            <button type="button" onClick={fit} className="flex-1 rounded-md bg-primary p-3 font-semibold text-background">Fit to my budget</button>
          )}
          <button type="button" onClick={overBudget || allMeals.length < slots.length ? () => setConfirming(true) : pay} disabled={pending || fee === null || !allMeals.length || times.slice(0, meals).includes("")} className={`flex-1 rounded-md p-3 font-semibold disabled:opacity-40 ${overBudget ? "border" : "bg-primary text-background"}`}>
            {pending ? "Saving…" : overBudget ? "Continue anyway" : splitCredit(credit, total).due || !total ? `Confirm and pay ${naira(splitCredit(credit, total).due)}` : "Confirm with credit"}
          </button>
        </div>
      </section>}

      {confirming && (
        // Closes on Cancel, Esc or a tap outside.
        <dialog
          ref={(el) => { if (el && !el.open) el.showModal(); }}
          onClose={() => setConfirming(false)}
          onClick={(e) => { if (e.target === e.currentTarget) setConfirming(false); }}
          aria-labelledby="over-budget"
          className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border bg-surface p-0 text-foreground backdrop:bg-black/60"
        >
          <div className="space-y-4 p-4">
            <h2 id="over-budget" className="font-display text-xl">{overBudget ? "Go over your budget?" : "Pay for a shorter plan?"}</h2>
            {allMeals.length < slots.length && (
              <p>
                You will get food on {days.filter((d) => d.meals.some((m) => m.items.length)).length} of {days.length} days: {allMeals.length} of {slots.length} meals. The other {slots.length - allMeals.length} meals will not be delivered.
              </p>
            )}
            {overBudget && <p>This plan costs {naira(splitCredit(credit, total).due)}, which is {naira(-left)} more than your budget of {naira(Number(budget))}.</p>}
            <div className="flex justify-end gap-3">
              <button type="button" className={chip(false)} onClick={() => setConfirming(false)}>Cancel</button>
              <button type="button" className={chip(true)} onClick={() => { setConfirming(false); pay(); }}>{overBudget ? "Continue" : splitCredit(credit, total).due ? `Pay ${naira(splitCredit(credit, total).due)}` : "Confirm"}</button>
            </div>
          </div>
        </dialog>
      )}

      <div className="sticky bottom-[calc(3.75rem+env(safe-area-inset-bottom)+var(--badge-space,0px))] md:bottom-2 -mx-4 flex justify-between gap-3 border-t bg-surface p-3">
        {step > 0 ? <button type="button" className={chip(false)} onClick={() => go(step - 1)}>Back</button> : <span />}
        {step < 2 && (
          <button type="button" className={`${chip(true)} disabled:opacity-40`} disabled={!ready} onClick={() => go(step + 1)}>
            {step === 0 ? "Pick meals" : "See preview"}
          </button>
        )}
      </div>
    </div>
  );
}
