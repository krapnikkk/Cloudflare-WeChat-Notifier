ALTER TABLE bot_state ADD COLUMN base_url TEXT;

ALTER TABLE delivery_log ADD COLUMN upstream_message_id TEXT;

CREATE TABLE login_session_v2 (
  session_id TEXT PRIMARY KEY,
  qrcode_token TEXT NOT NULL,
  qrcode_img_content TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN (
      'wait',
      'scanned',
      'need_verifycode',
      'verify_code_blocked',
      'binded_redirect',
      'confirmed',
      'expired'
    )
  ),
  polling_base_url TEXT,
  expires_at TEXT NOT NULL,
  bot_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT INTO login_session_v2 (
  session_id,
  qrcode_token,
  qrcode_img_content,
  status,
  polling_base_url,
  expires_at,
  bot_id,
  created_at,
  updated_at
)
SELECT
  session_id,
  qrcode_token,
  qrcode_img_content,
  status,
  NULL,
  expires_at,
  bot_id,
  created_at,
  updated_at
FROM login_session;

DROP TABLE login_session;

ALTER TABLE login_session_v2 RENAME TO login_session;

CREATE INDEX IF NOT EXISTS idx_login_session_expires_at ON login_session(expires_at);
