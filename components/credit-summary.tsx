import { splitCredit } from "@/lib/credit";

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

// The credit line and the total. A discount or credit strikes out the price before it.
export function TotalRows({ balance, total, before }: { balance: number; total: number; before: number }) {
  const { used, due } = splitCredit(balance, total);
  return (
    <>
      {used > 0 && <p className="flex justify-between"><span>Credit</span><span>−{naira(used)}</span></p>}
      <p className="flex justify-between text-lg font-semibold text-primary">
        <span>Total</span>
        <span>
          {before > due && <s className="mr-2 font-normal opacity-60">{naira(before)}</s>}
          {naira(due)}
        </span>
      </p>
    </>
  );
}
