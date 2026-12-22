import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// Square app icons made from the logo at build time. Padding keeps it clear of rounded or circular masks.
export function generateStaticParams() {
  return [{ size: "192" }, { size: "512" }];
}

export async function GET(_: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size);
  if (size !== 192 && size !== 512) return new Response("Not found", { status: 404 });
  const logo = await readFile(join(process.cwd(), "public/logo.png"), "base64");
  const width = Math.round(size * 0.72);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#141110" }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={`data:image/png;base64,${logo}`} width={width} height={Math.round((width * 380) / 609)} />
      </div>
    ),
    { width: size, height: size },
  );
}
