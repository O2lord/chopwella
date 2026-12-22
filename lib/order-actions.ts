"use server";

import { revalidatePath } from "next/cache";
import { requireSignedIn } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// advance_order() checks who may make each move.
export async function advance(orderId: number, to: string, formData?: FormData) {
  await requireSignedIn();
  const supabase = await createClient();
  const { error } = await supabase.rpc("advance_order", {
    p_order: orderId,
    p_to: to,
    p_rider: formData?.get("rider") || null,
  });
  if (error) throw new Error(`Could not update the order: ${error.message}`);
  revalidatePath("/", "layout");
}
