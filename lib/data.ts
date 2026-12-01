import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase-server";
import type { DaySummary, Workout } from "./plan";

export async function ownerClient() {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) redirect("/login");
  const { data: ok } = await sb.rpc("claim_ownership");
  if (!ok) {
    await sb.auth.signOut();
    redirect("/login");
  }
  return { sb, user: auth.user };
}

export async function getWeekDays(sb: Awaited<ReturnType<typeof supabaseServer>>, week: number) {
  const { data, error } = await sb.from("daily_summary").select("*").eq("week", week).order("date");
  if (error) throw new Error(error.message);
  return (data ?? []) as DaySummary[];
}

export async function getWorkouts(sb: Awaited<ReturnType<typeof supabaseServer>>, from: string, to: string, limit = 50) {
  const { data, error } = await sb
    .from("workouts")
    .select("id,source,name,sport,start_time,local_date,duration_s,distance_m,avg_hr")
    .gte("local_date", from)
    .lte("local_date", to)
    .order("start_time", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as Workout[];
}
