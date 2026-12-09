-- Disabled-by-default WhatsApp ingress. No customer/anonymous access.
-- Retention must be scheduled and verified before enabling live ingestion.
CREATE TABLE IF NOT EXISTS public.whatsapp_inbox (
  phone_number_id text NOT NULL CHECK (phone_number_id ~ '^[0-9]+$'),
  message_id text NOT NULL CHECK (length(message_id) BETWEEN 1 AND 512),
  sender text NOT NULL CHECK (sender ~ '^[0-9]{5,20}$'),
  message_type text NOT NULL CHECK (length(message_type) BETWEEN 1 AND 40),
  content text CHECK (content IS NULL OR length(content) <= 2000),
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (phone_number_id, message_id)
);
ALTER TABLE public.whatsapp_inbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_inbox FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.whatsapp_inbox TO service_role;
CREATE INDEX IF NOT EXISTS whatsapp_inbox_received_at_idx ON public.whatsapp_inbox (received_at);
COMMENT ON TABLE public.whatsapp_inbox IS 'Private, minimal ingress queue; no raw payloads. Purge after 7 days. No live activation until retention and order worker are validated.';
