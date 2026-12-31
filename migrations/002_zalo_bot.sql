-- Nhóm (hoặc chat riêng) mà bot Zalo đã thấy. Chỉ nhóm được bật mới nhận tin.
CREATE TABLE IF NOT EXISTS zalo_groups (
  chat_id TEXT PRIMARY KEY,
  chat_type TEXT NOT NULL DEFAULT 'GROUP',
  name TEXT NOT NULL DEFAULT '',
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Bài khuyến mãi: nội dung, ảnh và lịch gửi (giờ Việt Nam)
CREATE TABLE IF NOT EXISTS zalo_posts (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  image BYTEA,
  image_mime TEXT,
  layout TEXT NOT NULL DEFAULT 'text_first',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  times TEXT[] NOT NULL DEFAULT '{}',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Nhật ký gửi. UNIQUE để mỗi khung giờ chỉ gửi một lần vào mỗi nhóm.
CREATE TABLE IF NOT EXISTS zalo_sends (
  id SERIAL PRIMARY KEY,
  post_id INTEGER NOT NULL REFERENCES zalo_posts(id) ON DELETE CASCADE,
  chat_id TEXT NOT NULL REFERENCES zalo_groups(chat_id) ON DELETE CASCADE,
  slot TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'sending',
  error TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (post_id, chat_id, slot)
);
