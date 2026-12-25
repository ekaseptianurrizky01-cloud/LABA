ALTER TABLE laba.products ADD COLUMN IF NOT EXISTS unit text NOT NULL DEFAULT 'pcs';
ALTER TABLE laba.products ADD COLUMN IF NOT EXISTS barcode text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS products_barcode_idx ON laba.products(barcode);
REVOKE ALL ON ALL TABLES IN SCHEMA laba FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA laba FROM PUBLIC, anon, authenticated;
