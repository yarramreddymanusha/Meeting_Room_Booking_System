-- Optional PostgreSQL initialization script for container bootstrap.
-- Authoritative schema migrations are managed by Alembic in backend/alembic/.
CREATE EXTENSION IF NOT EXISTS btree_gist;
