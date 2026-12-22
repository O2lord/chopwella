import { authenticate } from "@/lib/mcp/auth";
import { publicOrigin } from "@/lib/mcp/origin";
import { handleMessage } from "@/lib/mcp/server";

export async function POST(request: Request) {
  const origin = publicOrigin(request);
  // Browsers send Origin. Stop other websites from calling this.
  const from = request.headers.get("origin");
  if (from && ![origin, "https://claude.ai", "https://claude.com"].includes(from)) {
    return new Response("Origin not allowed.", { status: 403 });
  }

  const user = await authenticate(request);
  if ("status" in user) {
    return Response.json(
      { error: user.message },
      {
        status: user.status,
        headers:
          user.status === 401
            ? { "WWW-Authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource"` }
            : {},
      },
    );
  }

  const message = await request.json().catch(() => null);
  if (!message || typeof message !== "object") {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Invalid JSON." } }, { status: 400 });
  }
  const answer = await handleMessage(message, user);
  return answer ? Response.json(answer) : new Response(null, { status: 202 });
}

// No server-to-client stream or sessions.
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
