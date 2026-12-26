// Shared additive schema. Run before routing traffic to a new PostgreSQL database.
export const schema = `
    CREATE TABLE IF NOT EXISTS chats (
      id uuid PRIMARY KEY, tenant text NOT NULL, awb text NOT NULL, body jsonb NOT NULL
    );
    -- Keep all original chats and use their already persisted NDR IDs.
    CREATE UNIQUE INDEX IF NOT EXISTS chats_by_event ON chats (tenant,(body->>'ndr'));
    ALTER TABLE chats DROP CONSTRAINT IF EXISTS chats_tenant_awb_key;
    CREATE TABLE IF NOT EXISTS suppressed(contact text PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS inbox (
      tenant text NOT NULL, ndr_id text NOT NULL, awb text NOT NULL, reason text NOT NULL,
      attempted_at timestamptz NOT NULL, present boolean NOT NULL DEFAULT true,
      PRIMARY KEY(tenant,ndr_id)
    );
    ALTER TABLE inbox ADD COLUMN IF NOT EXISTS outreach_checked_at timestamptz;
    CREATE TABLE IF NOT EXISTS feed_runs (
      tenant text PRIMARY KEY, completed_at timestamptz, last_error text
    );
    CREATE TABLE IF NOT EXISTS budgets (fingerprint text PRIMARY KEY, body jsonb NOT NULL);
    CREATE TABLE IF NOT EXISTS operations (
      chat_id uuid PRIMARY KEY REFERENCES chats(id), token uuid NOT NULL UNIQUE, body jsonb NOT NULL
    );
ALTER TABLE chats ADD COLUMN IF NOT EXISTS checked_at timestamptz;
ALTER TABLE inbox ADD COLUMN IF NOT EXISTS outreach_due boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS runtime_locks (
  resource text PRIMARY KEY, holder uuid NOT NULL, expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS feed_checkpoint (
  tenant text PRIMARY KEY, snapshot jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_shipment ON chats(tenant,awb);
CREATE INDEX IF NOT EXISTS open_feed ON inbox(tenant,attempted_at) WHERE present;`;
