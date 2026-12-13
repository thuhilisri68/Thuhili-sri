CREATE TABLE notification_events (
  provider_id text NOT NULL, status text NOT NULL, order_id uuid NOT NULL REFERENCES orders(id),
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(provider_id,status)
);
CREATE INDEX notification_provider ON notification_jobs(provider_id) WHERE provider_id IS NOT NULL;
