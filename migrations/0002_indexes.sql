CREATE INDEX IF NOT EXISTS idx_delivery_log_source_created_at
  ON delivery_log(source, created_at DESC, delivery_id DESC);

CREATE INDEX IF NOT EXISTS idx_delivery_log_status_created_at
  ON delivery_log(status, created_at DESC, delivery_id DESC);

CREATE INDEX IF NOT EXISTS idx_delivery_log_stale_queued
  ON delivery_log(updated_at ASC, delivery_id ASC)
  WHERE status = 'queued' AND attempts = 0;
