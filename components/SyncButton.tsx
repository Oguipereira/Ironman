"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { IconRefresh } from "./icons";

export default function SyncButton({ days }: { days?: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      await supabaseBrowser().functions.invoke("api/sync", { body: days ? { days } : {} });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <button className={busy ? "icon-btn spinning" : "icon-btn"} onClick={run} disabled={busy} aria-label="Sincronizar agora" title="Sincronizar agora">
      <IconRefresh width={20} height={20} />
    </button>
  );
}
