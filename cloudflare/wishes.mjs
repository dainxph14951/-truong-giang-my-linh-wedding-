function json(body, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/wishes") return json({ code: "not_found" }, 404);
    if (!env.WISHES_WORKER_TOKEN || request.headers.get("Authorization") !== `Bearer ${env.WISHES_WORKER_TOKEN}`) {
      return json({ code: "unauthorized" }, 401);
    }

    try {
      if (request.method === "GET") {
        const offset = url.searchParams.get("offset") ?? "0";
        if (!/^\d{1,9}$/.test(offset)) return json({ code: "invalid_offset" }, 400);
        const { results } = await env.DB.prepare(`
          SELECT id, name, message, created_at FROM wedding_wishes
          ORDER BY created_at DESC, id DESC LIMIT 100 OFFSET ?
        `).bind(Number(offset)).all();
        return json(results);
      }
      if (request.method !== "POST") return json({ code: "method_not_allowed" }, 405);

      const { p_id: id, p_name: name, p_message: message, p_sender_hash: senderHash } = await request.json();
      // D1 runs the conditional insert and lookup in one transaction.
      const [, lookup] = await env.DB.batch([
        env.DB.prepare(`
          INSERT INTO wedding_wishes (id, name, message, sender_hash)
          SELECT ?, ?, ?, ?
          WHERE NOT EXISTS (
            SELECT 1 FROM wedding_wishes
            WHERE sender_hash = ? AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 seconds')
          )
          ON CONFLICT (id) DO NOTHING
        `).bind(id, name, message, senderHash, senderHash),
        env.DB.prepare("SELECT name, message, sender_hash FROM wedding_wishes WHERE id = ?").bind(id),
      ]);
      const previous = lookup.results[0];
      if (!previous) return json({ status: "rate_limited" });
      if (previous.name !== name || previous.message !== message || previous.sender_hash !== senderHash) {
        return json({ status: "conflict" });
      }
      return json({ status: "saved", id });
    } catch {
      return json({ code: "storage_unavailable" }, 503);
    }
  },
};
