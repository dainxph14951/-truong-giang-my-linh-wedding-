// Bridge the existing invitation UI to the source invitation's wishes API.
(() => {
  let pendingWish = null;
  const messages = {
    rate_limited: 'Bạn vừa gửi lời chúc. Vui lòng chờ 30 giây rồi thử lại nhé.',
    invalid_input: 'Tên cần từ 1–80 ký tự và lời chúc từ 1–1.000 ký tự hợp lệ.',
    not_configured: 'Chức năng nhận lời chúc chưa sẵn sàng. Bạn vui lòng quay lại sau nhé.',
    request_conflict: 'Lượt gửi này không hợp lệ. Vui lòng thử gửi lại.',
    storage_unavailable: 'Chưa thể lưu lời chúc lúc này. Bạn vui lòng thử lại sau nhé.',
  };
  async function request(url, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      const result = await response.json();
      if (!response.ok) {
        if (result?.code === 'request_conflict') pendingWish = null;
        throw new Error(messages[result?.code] || 'Chưa thể xác nhận lời chúc đã được lưu. Bạn vui lòng thử lại nhé.');
      }
      return result;
    } catch (error) {
      if (error instanceof TypeError || error.name === 'AbortError') {
        throw new Error('Kết nối bị gián đoạn. Lời chúc vẫn còn ở đây, bạn vui lòng bấm gửi lại nhé.');
      }
      throw error;
    } finally { clearTimeout(timeout); }
  }
  globalThis.weddingWishes = {
    async list() {
      const rows = new Map();
      for (let offset = 0; ; offset += 100) {
        const result = await request(`/api/wishes?offset=${offset}`, { cache: 'no-store' });
        if (!Array.isArray(result?.wishes) || result.wishes.some(row => !row
          || typeof row.id !== 'string' || typeof row.name !== 'string'
          || typeof row.message !== 'string' || typeof row.created_at !== 'string')) {
          throw new Error('Máy chủ chưa trả về danh sách lời chúc hợp lệ.');
        }
        result.wishes.forEach(row => rows.set(row.id, {
          id: row.id, name: row.name, message: row.message, createdAt: row.created_at,
        }));
        if (result.wishes.length < 100) return [...rows.values()];
      }
    },
    async submit(_cardId, values) {
      const name = values.name.trim();
      const message = values.message.trim();
      if (typeof globalThis.crypto?.randomUUID !== 'function') {
        throw new Error('Bạn vui lòng mở thiệp bằng HTTPS trên trình duyệt mới để gửi lời chúc nhé.');
      }
      if (!pendingWish || pendingWish.name !== name || pendingWish.message !== message) {
        pendingWish = { id: crypto.randomUUID(), name, message };
      }
      const wish = pendingWish;
      const result = await request('/api/wishes', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(wish),
      });
      if (result?.saved !== true || result.id !== wish.id) {
        throw new Error('Chưa thể xác nhận lời chúc đã được lưu. Bạn vui lòng thử lại nhé.');
      }
      pendingWish = null;
      return { ...wish, createdAt: new Date().toISOString() };
    },
  };
})();
