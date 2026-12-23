CREATE INDEX idx_memberships_user ON memberships(user_id, tenant_id);
CREATE INDEX idx_sessions_expiry ON sessions(expires_at);

CREATE TABLE oidc_attempts (
  state_hash TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  verifier TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX idx_oidc_attempts_expiry ON oidc_attempts(expires_at);

CREATE TABLE workspace_invites (
  token_hash TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  email TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL,
  accepted_at TEXT
);
CREATE INDEX idx_workspace_invites_expiry ON workspace_invites(expires_at);

ALTER TABLE products ADD COLUMN deleted_at TEXT;
CREATE INDEX idx_live_products ON products(tenant_id,id) WHERE deleted_at IS NULL;
CREATE INDEX idx_workspace_faqs ON knowledge_items(tenant_id,id) WHERE kind = 'faq';

CREATE TRIGGER workspace_product_insert AFTER INSERT ON products BEGIN
  UPDATE tenants SET knowledge_version = knowledge_version + 1 WHERE id = NEW.tenant_id;
END;
CREATE TRIGGER workspace_product_update AFTER UPDATE ON products BEGIN
  UPDATE tenants SET knowledge_version = knowledge_version + 1 WHERE id = NEW.tenant_id;
END;
CREATE TRIGGER workspace_faq_insert AFTER INSERT ON knowledge_items WHEN NEW.kind = 'faq' BEGIN
  UPDATE tenants SET knowledge_version = knowledge_version + 1 WHERE id = NEW.tenant_id;
END;
CREATE TRIGGER workspace_faq_update AFTER UPDATE ON knowledge_items WHEN NEW.kind = 'faq' BEGIN
  UPDATE tenants SET knowledge_version = knowledge_version + 1 WHERE id = NEW.tenant_id;
END;
CREATE TRIGGER workspace_faq_delete AFTER DELETE ON knowledge_items WHEN OLD.kind = 'faq' BEGIN
  UPDATE tenants SET knowledge_version = knowledge_version + 1 WHERE id = OLD.tenant_id;
END;
