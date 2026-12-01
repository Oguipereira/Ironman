import { ownerClient } from "@/lib/data";
import Connections from "./Connections";

export const dynamic = "force-dynamic";

export default async function ConexoesPage({ searchParams }: { searchParams: Promise<{ strava?: string }> }) {
  const { sb } = await ownerClient();
  const sp = await searchParams;
  const { data } = await sb.from("sync_runs").select("*").order("started_at", { ascending: false }).limit(6);
  return <Connections stravaResult={sp.strava ?? null} runs={data ?? []} />;
}
