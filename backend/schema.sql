BEGIN;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  phone text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'client' CHECK (role IN ('client','admin')),
  email_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS account_tokens (
  token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('verify','reset')), expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS account_tokens_user_idx ON account_tokens(user_id,purpose);
CREATE TABLE IF NOT EXISTS facilities (
  id text PRIMARY KEY, name text NOT NULL, timezone text NOT NULL DEFAULT 'Europe/Moscow',
  enabled boolean NOT NULL DEFAULT false, rate_rub integer NOT NULL DEFAULT 0 CHECK (rate_rub >= 0),
  max_guests integer NOT NULL DEFAULT 8 CHECK (max_guests BETWEEN 1 AND 50),
  min_hours integer NOT NULL DEFAULT 2 CHECK (min_hours >= 1),
  max_hours integer NOT NULL DEFAULT 6 CHECK (max_hours BETWEEN min_hours AND 24),
  open_hour integer NOT NULL DEFAULT 10 CHECK (open_hour BETWEEN 0 AND 23),
  close_hour integer NOT NULL DEFAULT 23 CHECK (close_hour BETWEEN open_hour+1 AND 24),
  cancel_hours integer NOT NULL DEFAULT 24 CHECK (cancel_hours >= 0),
  booking_days integer NOT NULL DEFAULT 90 CHECK (booking_days BETWEEN 1 AND 365),
  consent_version text NOT NULL DEFAULT 'draft', updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO facilities(id,name) VALUES ('main','Культ Бани') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS catalog (
  id text PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('program','extra')),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '', price_rub integer NOT NULL CHECK (price_rub >= 0),
  minutes integer CHECK (minutes IS NULL OR minutes > 0), image text,
  active boolean NOT NULL DEFAULT true, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS masters (
  id text PRIMARY KEY, name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  specialty text NOT NULL DEFAULT '', days smallint[] NOT NULL DEFAULT '{0,1,2,3,4,5,6}'
    CHECK (days <@ ARRAY[0,1,2,3,4,5,6]::smallint[]),
  active boolean NOT NULL DEFAULT true, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), facility_id text NOT NULL REFERENCES facilities(id),
  kind text NOT NULL CHECK (kind IN ('booking','block')),
  status text NOT NULL CHECK (status IN ('confirmed','cancelled','completed','no_show','blocked')),
  start_at timestamptz NOT NULL, end_at timestamptz NOT NULL CHECK (end_at > start_at),
  user_id uuid REFERENCES users(id), guest_token_hash text UNIQUE,
  contact_name text, contact_phone text, contact_email text,
  guests integer CHECK (guests IS NULL OR guests > 0), master_id text REFERENCES masters(id),
  rate_rub integer CHECK (rate_rub IS NULL OR rate_rub >= 0), total_rub integer CHECK (total_rub IS NULL OR total_rub >= 0),
  consent_version text, consent_at timestamptz, reason text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind='block' AND status IN ('blocked','cancelled')) OR
    (kind='booking' AND status IN ('confirmed','cancelled','completed','no_show'))),
  CHECK (kind='block' OR (guests IS NOT NULL AND contact_name IS NOT NULL AND contact_phone IS NOT NULL
    AND contact_email IS NOT NULL AND rate_rub IS NOT NULL AND total_rub IS NOT NULL
    AND consent_version IS NOT NULL AND consent_at IS NOT NULL)),
  EXCLUDE USING gist (facility_id WITH =, tstzrange(start_at,end_at,'[)') WITH &&)
    WHERE (status IN ('confirmed','blocked'))
);
CREATE INDEX IF NOT EXISTS reservations_facility_date_idx ON reservations(facility_id,start_at);
CREATE INDEX IF NOT EXISTS reservations_user_idx ON reservations(user_id,start_at DESC);
CREATE TABLE IF NOT EXISTS reservation_items (
  reservation_id uuid NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  catalog_id text NOT NULL REFERENCES catalog(id), kind text NOT NULL CHECK (kind IN ('program','extra')),
  name text NOT NULL, price_rub integer NOT NULL CHECK (price_rub >= 0),
  PRIMARY KEY(reservation_id,catalog_id)
);
CREATE TABLE IF NOT EXISTS audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES users(id), entity_id text NOT NULL, action text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_events_entity_idx ON audit_events(entity_id,created_at DESC);
COMMIT;
