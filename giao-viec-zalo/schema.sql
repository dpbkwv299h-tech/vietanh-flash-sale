CREATE TABLE IF NOT EXISTS nguoi (
  id SERIAL PRIMARY KEY,
  ten TEXT NOT NULL,
  vai TEXT NOT NULL CHECK (vai IN ('quan_ly','nhan_vien')),
  hoat_dong BOOLEAN NOT NULL DEFAULT TRUE,
  ma_vao TEXT UNIQUE,            -- băm của mã trong liên kết đăng nhập
  ma_vao_het TIMESTAMPTZ,
  ma_zalo TEXT UNIQUE,           -- mã dùng một lần để ghép tài khoản Zalo
  zalo_id TEXT UNIQUE,
  zalo_chat TEXT,                -- có khi người này đã nhắn riêng cho bot
  cho_anh INTEGER,               -- việc đang chờ ảnh gửi qua Zalo
  cho_anh_luc TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS phien (
  ma TEXT PRIMARY KEY,
  nguoi_id INTEGER NOT NULL REFERENCES nguoi(id),
  het TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS viec (
  id SERIAL PRIMARY KEY,
  ten TEXT NOT NULL,
  nguoi_id INTEGER NOT NULL REFERENCES nguoi(id),
  giao_boi INTEGER NOT NULL REFERENCES nguoi(id),
  han TIMESTAMPTZ NOT NULL,
  trang_thai SMALLINT NOT NULL DEFAULT 0 CHECK (trang_thai BETWEEN 0 AND 3), -- 0 mới giao, 1 đang làm, 2 chờ duyệt, 3 hoàn thành
  tien_do SMALLINT NOT NULL DEFAULT 0 CHECK (tien_do BETWEEN 0 AND 100),
  buoc JSONB NOT NULL DEFAULT '[]',
  vong INTEGER NOT NULL DEFAULT 1, -- tăng khi bị trả lại, để phải nộp ảnh mới
  huy BOOLEAN NOT NULL DEFAULT FALSE,
  nhac_truoc BOOLEAN NOT NULL DEFAULT FALSE,
  nhac_tre BOOLEAN NOT NULL DEFAULT FALSE,
  tao_luc TIMESTAMPTZ NOT NULL DEFAULT now(),
  nop_luc TIMESTAMPTZ,
  xong_luc TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS anh (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  viec_id INTEGER NOT NULL REFERENCES viec(id),
  vong INTEGER NOT NULL,
  nguoi_id INTEGER NOT NULL REFERENCES nguoi(id),
  loai TEXT NOT NULL,
  du_lieu BYTEA NOT NULL,
  luc TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS anh_viec ON anh(viec_id, vong);
CREATE INDEX IF NOT EXISTS anh_luc ON anh(luc DESC);
-- Ảnh vừa gửi qua Zalo, đợi gom đủ loạt hoặc đợi biết của việc nào. Giữ 1 giờ.
CREATE TABLE IF NOT EXISTS anh_cho (
  id SERIAL PRIMARY KEY,
  nguoi_id INTEGER NOT NULL REFERENCES nguoi(id),
  chat TEXT NOT NULL,
  viec_id INTEGER,
  du_lieu BYTEA,                 -- trống nghĩa là tải hỏng
  da_hoi BOOLEAN NOT NULL DEFAULT FALSE,
  luc TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS anh_cho_nguoi ON anh_cho(nguoi_id);
CREATE TABLE IF NOT EXISTS lich_su (
  id SERIAL PRIMARY KEY,
  viec_id INTEGER NOT NULL REFERENCES viec(id),
  nguoi_id INTEGER REFERENCES nguoi(id),
  noi_dung TEXT NOT NULL,
  luc TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lich_su_viec ON lich_su(viec_id);
CREATE TABLE IF NOT EXISTS cau_hinh (khoa TEXT PRIMARY KEY, gia_tri TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tin_den (id TEXT PRIMARY KEY, luc TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS tin_di (
  id SERIAL PRIMARY KEY,
  chat TEXT NOT NULL,
  noi_dung TEXT NOT NULL,
  du_phong INTEGER[] NOT NULL DEFAULT '{}', -- nhắn riêng những người này nếu gửi nhóm hỏng
  lan SMALLINT NOT NULL DEFAULT 0,
  gui_sau TIMESTAMPTZ NOT NULL DEFAULT now(),
  xong BOOLEAN NOT NULL DEFAULT FALSE,
  loi TEXT,
  luc TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tin_di_cho ON tin_di(gui_sau) WHERE NOT xong;
CREATE TABLE IF NOT EXISTS viec_lap (
  id SERIAL PRIMARY KEY,
  ten TEXT NOT NULL,
  nguoi_id INTEGER NOT NULL REFERENCES nguoi(id),
  giao_boi INTEGER NOT NULL REFERENCES nguoi(id),
  buoc JSONB NOT NULL DEFAULT '[]',
  thu INTEGER[] NOT NULL DEFAULT '{}', -- 1 thứ hai … 7 chủ nhật; trống thì dùng ngay_thang
  ngay_thang INTEGER,
  gio_giao TEXT NOT NULL,              -- giờ Việt Nam, HH:MM
  gio_han TEXT NOT NULL,
  han_sau INTEGER NOT NULL DEFAULT 0,  -- hạn sau ngày giao mấy ngày
  bat BOOLEAN NOT NULL DEFAULT TRUE,
  xoa BOOLEAN NOT NULL DEFAULT FALSE,
  tu_luc TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE viec ADD COLUMN IF NOT EXISTS lap_id INTEGER REFERENCES viec_lap(id);
ALTER TABLE viec ADD COLUMN IF NOT EXISTS lap_ngay DATE;
CREATE UNIQUE INDEX IF NOT EXISTS viec_lap_ngay ON viec(lap_id, lap_ngay);
