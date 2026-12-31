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
-- Ảnh tự xóa 48 giờ sau khi nộp (việc chờ duyệt thì giữ đến khi duyệt): chỉ bỏ du_lieu, giữ dòng này và dấu vân để nhận ra ảnh cũ gửi lại.
-- Ảnh có trước khi thêm tính năng này được tính 48 giờ từ lúc nâng cấp.
ALTER TABLE anh ALTER COLUMN du_lieu DROP NOT NULL;
ALTER TABLE anh ADD COLUMN IF NOT EXISTS xoa_luc TIMESTAMPTZ NOT NULL DEFAULT now()+interval '48 hours';
ALTER TABLE anh ADD COLUMN IF NOT EXISTS bam TEXT;          -- băm của tệp
ALTER TABLE anh ADD COLUMN IF NOT EXISTS van BYTEA;         -- dấu vân, xem van.js
ALTER TABLE anh ADD COLUMN IF NOT EXISTS dau BIT(900);      -- bản rút gọn của van để lọc nhanh
ALTER TABLE anh ADD COLUMN IF NOT EXISTS chup_luc TIMESTAMPTZ; -- giờ chụp ghi trong ảnh, nếu có
ALTER TABLE anh ADD COLUMN IF NOT EXISTS giong UUID;        -- ảnh đã gửi trước đó mà ảnh này giống
ALTER TABLE anh ADD COLUMN IF NOT EXISTS trung BOOLEAN;     -- giống hệt từng byte
CREATE INDEX IF NOT EXISTS anh_bam ON anh(bam);
CREATE INDEX IF NOT EXISTS anh_xoa ON anh(xoa_luc) WHERE du_lieu IS NOT NULL;
-- Ảnh nghi là ảnh cũ: giống ảnh đã gửi, hoặc chụp trước khi giao việc hơn một giờ.
CREATE OR REPLACE VIEW anh_nghi AS
  SELECT a.id, a.viec_id, a.vong, a.trung, g.id AS cu_id, g.viec_id AS cu_viec, g.luc AS cu_luc, g.du_lieu IS NOT NULL AS cu_con, gv.ten AS cu_ten, gn.ten AS cu_nguoi,
    CASE WHEN a.chup_luc<v.tao_luc-interval '1 hour' THEN a.chup_luc END AS chup_luc
  FROM anh a JOIN viec v ON v.id=a.viec_id LEFT JOIN anh g ON g.id=a.giong LEFT JOIN viec gv ON gv.id=g.viec_id LEFT JOIN nguoi gn ON gn.id=g.nguoi_id
  WHERE g.id IS NOT NULL OR a.chup_luc<v.tao_luc-interval '1 hour';
-- Khuyến mãi gửi vào nhóm khách
CREATE TABLE IF NOT EXISTS khuyen_mai (
  id SERIAL PRIMARY KEY,
  ten TEXT NOT NULL,
  noi_dung TEXT NOT NULL DEFAULT '',
  tu DATE NOT NULL,
  den DATE NOT NULL,
  anh BYTEA,
  loai TEXT,
  ma_anh TEXT UNIQUE, -- mã trong đường dẫn ảnh công khai, đổi mỗi lần thay ảnh
  bat BOOLEAN NOT NULL DEFAULT TRUE,
  xoa BOOLEAN NOT NULL DEFAULT FALSE,
  tao_boi INTEGER REFERENCES nguoi(id),
  tao_luc TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS km_khung (ngay DATE, gio SMALLINT, PRIMARY KEY(ngay, gio)); -- khung giờ đã xử lý
ALTER TABLE tin_di ADD COLUMN IF NOT EXISTS anh TEXT;        -- đường dẫn ảnh gửi kèm
ALTER TABLE tin_di ADD COLUMN IF NOT EXISTS het TIMESTAMPTZ; -- quá giờ này thì không gửi nữa
ALTER TABLE khuyen_mai ADD COLUMN IF NOT EXISTS san_pham TEXT NOT NULL DEFAULT ''; -- mỗi dòng một món kèm giá
-- Bài đăng một lần đúng ngày giờ: dang_luc có giá trị thì không gửi theo khung 8, 12, 16 giờ nữa.
ALTER TABLE khuyen_mai ADD COLUMN IF NOT EXISTS dang_luc TIMESTAMPTZ;
ALTER TABLE khuyen_mai ADD COLUMN IF NOT EXISTS xem_luc TIMESTAMPTZ;   -- đã gửi bản xem trước cho quản lý
ALTER TABLE khuyen_mai ADD COLUMN IF NOT EXISTS dang_xong TIMESTAMPTZ; -- đã xử lý, không đăng lại nữa
ALTER TABLE khuyen_mai ADD COLUMN IF NOT EXISTS da_gui TIMESTAMPTZ;    -- Zalo báo đã nhận
ALTER TABLE khuyen_mai ADD COLUMN IF NOT EXISTS dang_loi TEXT;
ALTER TABLE tin_di ADD COLUMN IF NOT EXISTS km_id INTEGER; -- bài đăng một lần: không chắc đã lên hay chưa thì không gửi lại
