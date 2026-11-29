import { LLMS_FULL_TXT } from "@/lib/llms";

export const dynamic = "force-static";

export function GET() {
  return new Response(LLMS_FULL_TXT, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
