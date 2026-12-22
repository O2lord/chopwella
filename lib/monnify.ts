import "server-only";

async function call<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(`${process.env.MONNIFY_BASE_URL}${path}`, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.requestSuccessful) {
    throw new Error(`Monnify ${path} failed: ${res.status} ${json?.responseMessage ?? ""}`);
  }
  return json.responseBody as T;
}

async function authed<T>(path: string, body?: object) {
  const basic = Buffer.from(`${process.env.MONNIFY_API_KEY}:${process.env.MONNIFY_SECRET_KEY}`).toString("base64");
  const { accessToken } = await call<{ accessToken: string }>("/api/v1/auth/login", {
    method: "POST",
    headers: { Authorization: `Basic ${basic}` },
  });
  return call<T>(path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
}

export async function createPaymentAccount(o: { reference: string; amount: number; name: string; email: string }) {
  const { transactionReference } = await authed<{ transactionReference: string }>(
    "/api/v1/merchant/transactions/init-transaction",
    {
      amount: o.amount,
      customerName: o.name,
      customerEmail: o.email,
      paymentReference: o.reference,
      paymentDescription: `ChopWella order ${o.reference}`,
      currencyCode: "NGN",
      contractCode: process.env.MONNIFY_CONTRACT_CODE,
      paymentMethods: ["ACCOUNT_TRANSFER"],
    },
  );
  const account = await authed<{
    accountNumber: string;
    accountName: string;
    bankName: string;
    accountDurationSeconds: number;
  }>("/api/v1/merchant/bank-transfer/init-payment", { transactionReference });
  return { transactionReference, ...account };
}

export function queryPayment(reference: string) {
  return authed<{ paymentStatus: string; amountPaid: string | number | null }>(
    `/api/v2/merchant/transactions/query?paymentReference=${encodeURIComponent(reference)}`,
  );
}
