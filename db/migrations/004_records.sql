-- Records imported from V1. Money is integer centavos, including unit and add-on prices inside items.
CREATE TABLE business_days (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id   uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  business_date  date NOT NULL,
  shift          text NOT NULL DEFAULT '',
  prepared_by    text NOT NULL DEFAULT '',
  opening_fund_c bigint NOT NULL,
  actual_cash_c  bigint,
  closed_at      timestamptz,
  snapshot       jsonb,
  UNIQUE (id, workspace_id)
);
CREATE INDEX business_days_by_date ON business_days (workspace_id, business_date DESC);

-- created_by and voided_by hold the {id, name} stamp found in the file, or nothing.
CREATE TABLE sales (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    uuid NOT NULL,
  day_id          uuid NOT NULL,
  client_txn_id   text NOT NULL,
  display_id      text NOT NULL,
  created_at      timestamptz NOT NULL,
  status          text CHECK (status = 'voided'),
  void_reason     text,
  voided_at       timestamptz,
  created_by      jsonb,
  voided_by       jsonb,
  payment_method  text NOT NULL CHECK (payment_method IN ('Cash', 'GCash', 'Maya', 'Card')),
  items           jsonb NOT NULL,
  note            text NOT NULL DEFAULT '',
  cash_tendered_c bigint,
  change_due_c    bigint,
  UNIQUE (workspace_id, client_txn_id),
  FOREIGN KEY (day_id, workspace_id) REFERENCES business_days (id, workspace_id) ON DELETE CASCADE,
  CHECK (status IS DISTINCT FROM 'voided' OR (void_reason IS NOT NULL AND voided_at IS NOT NULL))
);

CREATE TABLE purchase_orders (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    uuid NOT NULL,
  day_id          uuid NOT NULL,
  client_txn_id   text NOT NULL,
  display_id      text NOT NULL,
  created_at      timestamptz NOT NULL,
  status          text NOT NULL CHECK (status IN ('Ordered', 'Received', 'voided')),
  previous_status text,
  void_reason     text,
  voided_at       timestamptz,
  created_by      jsonb,
  voided_by       jsonb,
  supplier        text NOT NULL,
  item            text NOT NULL,
  qty             numeric NOT NULL CHECK (qty >= 0),
  unit_cost_c     bigint NOT NULL CHECK (unit_cost_c >= 0),
  payment_source  text NOT NULL,
  UNIQUE (workspace_id, client_txn_id),
  FOREIGN KEY (day_id, workspace_id) REFERENCES business_days (id, workspace_id) ON DELETE CASCADE,
  CHECK (status <> 'voided' OR (void_reason IS NOT NULL AND voided_at IS NOT NULL))
);

CREATE TABLE petty_cash (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL,
  day_id        uuid NOT NULL,
  client_txn_id text NOT NULL,
  display_id    text NOT NULL,
  created_at    timestamptz NOT NULL,
  status        text CHECK (status = 'voided'),
  void_reason   text,
  voided_at     timestamptz,
  created_by    jsonb,
  voided_by     jsonb,
  type          text NOT NULL CHECK (type IN ('in', 'out')),
  amount_c      bigint NOT NULL CHECK (amount_c >= 0),
  reason        text NOT NULL DEFAULT '',
  staff         text NOT NULL DEFAULT '',
  UNIQUE (workspace_id, client_txn_id),
  FOREIGN KEY (day_id, workspace_id) REFERENCES business_days (id, workspace_id) ON DELETE CASCADE,
  CHECK (status IS DISTINCT FROM 'voided' OR (void_reason IS NOT NULL AND voided_at IS NOT NULL))
);

CREATE TABLE menu_overrides (
  workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  item_id      text NOT NULL,
  prices       jsonb NOT NULL DEFAULT '{}', -- centavos per size
  sold_out     boolean NOT NULL DEFAULT false,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, item_id)
);

CREATE TABLE import_files (
  workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  sha256       text NOT NULL,
  filename     text NOT NULL,
  raw_text     text NOT NULL, -- the file exactly as uploaded
  imported_by  uuid REFERENCES users (id) ON DELETE SET NULL,
  imported_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, sha256)
);
