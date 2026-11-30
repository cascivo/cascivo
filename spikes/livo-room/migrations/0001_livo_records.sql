-- Same table as cascivo_worker::room::MIGRATION.
CREATE TABLE IF NOT EXISTS livo_records (
  tenant TEXT NOT NULL,
  resource TEXT NOT NULL,
  id TEXT NOT NULL,
  version INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (tenant, resource, id)
);
