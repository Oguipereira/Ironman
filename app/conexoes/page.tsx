import { ownerClient } from "@/lib/data";
import Connections from "./Connections";

export const dynamic = "force-dynamic";

export default async function ConexoesPage() {
  const { sb } = await ownerClient();
  const { data } = await sb.from("sync_runs").select("*").eq("provider", "garmin").order("started_at", { ascending: false }).limit(6);
  return <Connections runs={data ?? []} />;
}
