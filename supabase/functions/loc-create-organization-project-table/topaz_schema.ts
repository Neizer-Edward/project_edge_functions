export const topazSchemaSQL = `
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS tclient (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    email TEXT,
    phone_number TEXT,
    created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS keys (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    value TEXT NOT NULL,
    active BOOLEAN DEFAULT FALSE,
    created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS devices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    os TEXT NOT NULL,
    key TEXT NULL,
    topaz_version TEXT NULL,
    created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS timeEntries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    key uuid REFERENCES keys(id) ON DELETE CASCADE,
    device uuid REFERENCES devices(id) ON DELETE CASCADE,
    check_in timestamptz DEFAULT now(),
    check_out timestamptz DEFAULT NULL,
    created_at timestamptz DEFAULT now()
);
`;
