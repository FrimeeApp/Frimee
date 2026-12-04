import { createBrowserSupabaseClient } from "@/services/supabase/client";

/**
 * A message the database wrote for me from outside the chat (a proposal from the itinerary): people with the
 * chat open get it at once, as when I send one from there.
 */
export function notifyChatMessage(chatId: string, message: { id: number; sender_id: string; sender_nombre: string; sender_profile_image: string | null; texto: string }) {
  const supabase = createBrowserSupabaseClient();
  const topic = `msg:${chatId}`;
  const payload = { ...message, created_at: new Date().toISOString() };
  const open = supabase.getChannels().find((c) => c.topic === `realtime:${topic}`);
  if (open) {
    void open.send({ type: "broadcast", event: "new_message", payload });
    return;
  }
  const channel = supabase.channel(topic);
  channel.subscribe((status) => {
    if (status !== "SUBSCRIBED") return;
    void channel.send({ type: "broadcast", event: "new_message", payload });
    setTimeout(() => {
      // Unless the chat was opened meanwhile and took the channel.
      if (supabase.getChannels().includes(channel)) void supabase.removeChannel(channel);
    }, 2000);
  });
}
