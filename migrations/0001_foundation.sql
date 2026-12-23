PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  auth_issuer TEXT NOT NULL,
  auth_subject TEXT NOT NULL,
  email TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(auth_issuer, auth_subject)
);
CREATE TABLE tenants (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK(status IN ('draft','active','suspended','deleted')),
  timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
  public_profile_json TEXT NOT NULL DEFAULT '{}',
  knowledge_version INTEGER NOT NULL DEFAULT 0,
  ai_enabled INTEGER NOT NULL DEFAULT 0 CHECK(ai_enabled IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE memberships (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  role TEXT NOT NULL CHECK(role IN ('owner','agent')),
  PRIMARY KEY(tenant_id,user_id)
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE TABLE ai_config_versions (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  id TEXT NOT NULL,
  version INTEGER NOT NULL,
  config_json TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,version)
);
CREATE UNIQUE INDEX idx_one_published_config
  ON ai_config_versions(tenant_id) WHERE published=1;
CREATE TABLE products (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  id TEXT NOT NULL,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  variant TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  base_price_idr INTEGER CHECK(base_price_idr >= 0),
  stock_qty INTEGER CHECK(stock_qty >= 0),
  min_order INTEGER NOT NULL DEFAULT 1 CHECK(min_order > 0),
  active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,sku)
);
CREATE INDEX idx_products_search ON products(tenant_id,active,name);
CREATE TABLE product_aliases (
  tenant_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  alias_norm TEXT NOT NULL,
  PRIMARY KEY(tenant_id,product_id,alias_norm),
  FOREIGN KEY(tenant_id,product_id) REFERENCES products(tenant_id,id)
);
CREATE INDEX idx_alias_lookup ON product_aliases(tenant_id,alias_norm);
CREATE TABLE price_tiers (
  tenant_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  min_qty INTEGER NOT NULL CHECK(min_qty > 0),
  unit_price_idr INTEGER NOT NULL CHECK(unit_price_idr >= 0),
  PRIMARY KEY(tenant_id,product_id,min_qty),
  FOREIGN KEY(tenant_id,product_id) REFERENCES products(tenant_id,id)
);
CREATE TABLE knowledge_items (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('faq','profile','policy','document_chunk')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'internal'
    CHECK(visibility IN ('public','internal','secret')),
  published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
  source_ref TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(tenant_id,id)
);
CREATE INDEX idx_knowledge ON knowledge_items(tenant_id,published,visibility,kind);
CREATE TABLE channel_connections (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  id TEXT NOT NULL,
  channel TEXT NOT NULL CHECK(channel IN ('web','whatsapp')),
  state TEXT NOT NULL DEFAULT 'not_connected',
  phone_number_id TEXT UNIQUE,
  messaging_account_id TEXT,
  wa_account_id TEXT,
  business_portfolio_id TEXT,
  credential_ref TEXT,
  token_expires_at TEXT,
  coexistence INTEGER NOT NULL DEFAULT 0 CHECK(coexistence IN (0,1)),
  ai_enabled INTEGER NOT NULL DEFAULT 0 CHECK(ai_enabled IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(tenant_id,id)
);
CREATE TABLE encrypted_secrets (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  id TEXT NOT NULL,
  key_version INTEGER NOT NULL,
  iv_b64 TEXT NOT NULL,
  ciphertext_b64 TEXT NOT NULL,
  purpose TEXT NOT NULL,
  PRIMARY KEY(tenant_id,id)
);
CREATE TABLE conversations (
  tenant_id TEXT NOT NULL,
  id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  external_contact_key TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'AI_ACTIVE'
    CHECK(mode IN ('AI_ACTIVE','WAITING_HUMAN','HUMAN_ACTIVE','CLOSED')),
  mode_epoch INTEGER NOT NULL DEFAULT 0,
  last_inbound_at TEXT,
  lease_owner TEXT,
  lease_until TEXT,
  lease_epoch INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(tenant_id,id),
  UNIQUE(tenant_id,channel_id,external_contact_key),
  FOREIGN KEY(tenant_id,channel_id) REFERENCES channel_connections(tenant_id,id)
);
CREATE INDEX idx_inbox ON conversations(tenant_id,mode,updated_at);
CREATE TABLE messages (
  tenant_id TEXT NOT NULL,
  id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  external_message_id TEXT,
  role TEXT NOT NULL CHECK(role IN ('customer','ai','human','system')),
  direction TEXT NOT NULL CHECK(direction IN ('in','out','internal')),
  body_ciphertext TEXT,
  redacted_preview TEXT,
  delivery_state TEXT NOT NULL DEFAULT 'received',
  evidence_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(tenant_id,id),
  UNIQUE(tenant_id,channel_id,external_message_id),
  FOREIGN KEY(tenant_id,conversation_id) REFERENCES conversations(tenant_id,id),
  FOREIGN KEY(tenant_id,channel_id) REFERENCES channel_connections(tenant_id,id)
);
CREATE INDEX idx_message_history ON messages(tenant_id,conversation_id,created_at);
CREATE TABLE public_chat_sessions (
  tenant_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  conversation_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  PRIMARY KEY(tenant_id,token_hash),
  FOREIGN KEY(tenant_id,conversation_id) REFERENCES conversations(tenant_id,id)
);
CREATE TABLE inbound_events (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  id TEXT NOT NULL,
  event_key TEXT NOT NULL,
  event_kind TEXT NOT NULL,
  payload_ciphertext TEXT,
  state TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,event_key)
);
CREATE INDEX idx_inbound_pending ON inbound_events(state,received_at);
CREATE TABLE outbox (
  tenant_id TEXT NOT NULL,
  id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  dedup_key TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT,
  provider_message_id TEXT,
  last_error_code TEXT,
  PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,dedup_key),
  FOREIGN KEY(tenant_id,message_id) REFERENCES messages(tenant_id,id)
);
CREATE INDEX idx_outbox_pending ON outbox(state,next_attempt_at);
CREATE TABLE leads (
  tenant_id TEXT NOT NULL,
  id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  summary_ciphertext TEXT,
  consent_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY(tenant_id,conversation_id) REFERENCES conversations(tenant_id,id)
);
CREATE TABLE billing_periods (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  id TEXT NOT NULL,
  plan_code TEXT NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  reply_quota INTEGER NOT NULL CHECK(reply_quota >= 0),
  used_replies INTEGER NOT NULL DEFAULT 0 CHECK(used_replies >= 0),
  reserved_replies INTEGER NOT NULL DEFAULT 0 CHECK(reserved_replies >= 0),
  status TEXT NOT NULL DEFAULT 'active',
  PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,period_start)
);
CREATE TABLE usage_events (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  kind TEXT NOT NULL,
  provider TEXT,
  model TEXT,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  cached_input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost_micro_usd INTEGER NOT NULL DEFAULT 0,
  wa_estimated_cost_idr REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(tenant_id,id), UNIQUE(tenant_id,idempotency_key)
);
CREATE INDEX idx_usage_period ON usage_events(tenant_id,created_at);
CREATE TABLE audit_events (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  id TEXT NOT NULL,
  actor_id TEXT,
  action TEXT NOT NULL,
  entity_id TEXT,
  metadata_redacted TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(tenant_id,id)
);
CREATE INDEX idx_audit_tenant_time ON audit_events(tenant_id,created_at);
