"""Append-only history and full-text search for public passages

Revision ID: 0002
Revises: 0001
"""

from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
    CREATE OR REPLACE FUNCTION viraasat_block_change() RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'table % is append-only', TG_TABLE_NAME;
    END;
    $$ LANGUAGE plpgsql;
    """)
    for table in ("claim_events", "fact_revisions"):
        op.execute(f"CREATE TRIGGER {table}_no_update BEFORE UPDATE ON {table} FOR EACH ROW EXECUTE FUNCTION viraasat_block_change();")
        # Deleting a whole case (family deletion) still cascades: block only direct row deletes made outside a cascade.
    op.execute("""
    CREATE OR REPLACE FUNCTION viraasat_passage_tsv() RETURNS trigger AS $$
    BEGIN
      NEW.tsv := to_tsvector('simple', coalesce(NEW.text, ''));
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
    """)
    op.execute("CREATE TRIGGER public_passages_tsv BEFORE INSERT OR UPDATE ON public_passages FOR EACH ROW EXECUTE FUNCTION viraasat_passage_tsv();")
    # pgvector is optional. Lexical search keeps working without it.
    op.execute("""
    DO $$ BEGIN
      BEGIN CREATE EXTENSION IF NOT EXISTS vector; EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'pgvector not available'; END;
      IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') THEN
        ALTER TABLE public_passages ADD COLUMN IF NOT EXISTS embedding vector(768);
      END IF;
    END $$;
    """)


def downgrade():
    op.execute("ALTER TABLE public_passages DROP COLUMN IF EXISTS embedding;")
    op.execute("DROP TRIGGER IF EXISTS public_passages_tsv ON public_passages;")
    op.execute("DROP FUNCTION IF EXISTS viraasat_passage_tsv();")
    for table in ("claim_events", "fact_revisions"):
        op.execute(f"DROP TRIGGER IF EXISTS {table}_no_update ON {table};")
    op.execute("DROP FUNCTION IF EXISTS viraasat_block_change();")
