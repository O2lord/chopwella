import { publicOrigin } from "@/lib/mcp/origin";

// Tells a connected app where to send people to sign in.
export function GET(request: Request) {
  return Response.json({
    resource: `${publicOrigin(request)}/api/mcp`,
    authorization_servers: [`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1`],
    bearer_methods_supported: ["header"],
  });
}
