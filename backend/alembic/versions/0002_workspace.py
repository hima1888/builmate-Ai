"""Projects, files, quizzes, roadmaps, profiles, settings, usage; chat modes and attachments.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-05

Security: same model as 0001. The backend connects as `postgres` and scopes every query to the
signed-in user. Each new table gets RLS with no policies and no privileges for Supabase's `anon` /
`authenticated` roles, so the Data API can never read them.

Uploaded files go in a private Supabase Storage bucket, `uploads`. The backend calls Storage with
the user's own access token, and the policies below only let a user touch objects under a folder
named after their user id.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NEW_TABLES = (
    "profiles",
    "user_settings",
    "projects",
    "uploaded_files",
    "quizzes",
    "quiz_questions",
    "roadmaps",
    "usage_records",
)


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    ]


def upgrade() -> None:
    op.create_table(
        "profiles",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("email", sa.String(320), nullable=True),
        sa.Column("display_name", sa.String(100), nullable=False, server_default=""),
        sa.Column("institution", sa.String(200), nullable=False, server_default=""),
        sa.Column("course", sa.String(200), nullable=False, server_default=""),
        sa.Column("skill_level", sa.String(20), nullable=False, server_default="beginner"),
        sa.Column("interests", sa.Text(), nullable=False, server_default=""),
        sa.Column("skills", sa.Text(), nullable=False, server_default=""),
        *_timestamps(),
    )

    op.create_table(
        "user_settings",
        sa.Column("user_id", sa.Uuid(), primary_key=True),
        sa.Column("theme", sa.String(10), nullable=False, server_default="dark"),
        sa.Column("response_length", sa.String(10), nullable=False, server_default="balanced"),
        sa.Column("explanation_level", sa.String(20), nullable=False, server_default="beginner"),
        sa.Column("preferred_language", sa.String(30), nullable=False, server_default=""),
        sa.Column("send_on_enter", sa.Boolean(), nullable=False, server_default=sa.true()),
        *_timestamps(),
    )

    op.create_table(
        "projects",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("tech_stack", sa.String(500), nullable=False, server_default=""),
        sa.Column("status", sa.String(20), nullable=False, server_default="idea"),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
        *_timestamps(),
        sa.CheckConstraint(
            "status IN ('idea', 'planning', 'building', 'testing', 'done')",
            name="ck_projects_status",
        ),
    )
    op.create_index("ix_projects_user_id_updated_at", "projects", ["user_id", "updated_at"])

    with op.batch_alter_table("conversations") as batch:
        batch.add_column(sa.Column("mode", sa.String(32), nullable=False, server_default="general"))
        batch.add_column(sa.Column("project_id", sa.Uuid(), nullable=True))
        batch.create_foreign_key(
            "fk_conversations_project_id",
            "projects",
            ["project_id"],
            ["id"],
            ondelete="SET NULL",
        )
    op.create_index("ix_conversations_project_id", "conversations", ["project_id"])

    with op.batch_alter_table("messages") as batch:
        batch.add_column(
            sa.Column("attachments", sa.JSON(), nullable=False, server_default=sa.text("'[]'"))
        )

    op.create_table(
        "uploaded_files",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column(
            "project_id",
            sa.Uuid(),
            sa.ForeignKey("projects.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("filename", sa.String(255), nullable=False),
        sa.Column("content_type", sa.String(100), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("storage_path", sa.String(600), nullable=False),
        sa.Column("extracted_text", sa.Text(), nullable=True),
        sa.Column("page_count", sa.Integer(), nullable=True),
        *_timestamps(),
        sa.CheckConstraint("kind IN ('document', 'image')", name="ck_uploaded_files_kind"),
    )
    op.create_index(
        "ix_uploaded_files_user_id_created_at", "uploaded_files", ["user_id", "created_at"]
    )
    op.create_index("ix_uploaded_files_project_id", "uploaded_files", ["project_id"])

    op.create_table(
        "quizzes",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column(
            "project_id",
            sa.Uuid(),
            sa.ForeignKey("projects.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("topic", sa.String(300), nullable=False),
        sa.Column("difficulty", sa.String(20), nullable=False),
        sa.Column("title", sa.String(300), nullable=False),
        sa.Column("score", sa.Integer(), nullable=True),
        sa.Column("total", sa.Integer(), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        *_timestamps(),
    )
    op.create_index("ix_quizzes_user_id_created_at", "quizzes", ["user_id", "created_at"])

    op.create_table(
        "quiz_questions",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "quiz_id",
            sa.Uuid(),
            sa.ForeignKey("quizzes.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("question", sa.Text(), nullable=False),
        sa.Column("options", sa.JSON(), nullable=False),
        sa.Column("correct_index", sa.Integer(), nullable=False),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column("user_answer", sa.Integer(), nullable=True),
    )
    op.create_index("ix_quiz_questions_quiz_id_position", "quiz_questions", ["quiz_id", "position"])

    op.create_table(
        "roadmaps",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("goal", sa.String(500), nullable=False),
        sa.Column("skill_level", sa.String(20), nullable=False),
        sa.Column("hours_per_week", sa.Integer(), nullable=False),
        sa.Column("duration_weeks", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(300), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("weeks", sa.JSON(), nullable=False),
        *_timestamps(),
    )
    op.create_index("ix_roadmaps_user_id_created_at", "roadmaps", ["user_id", "created_at"])

    op.create_table(
        "usage_records",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("feature", sa.String(32), nullable=False),
        sa.Column("model", sa.String(100), nullable=False),
        sa.Column("input_tokens", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("output_tokens", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("cache_read_tokens", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index(
        "ix_usage_records_user_id_created_at", "usage_records", ["user_id", "created_at"]
    )

    if op.get_bind().dialect.name == "postgresql":
        _lock_down_postgres()


def _lock_down_postgres() -> None:
    for table in NEW_TABLES:
        op.execute(f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY")
    tables = ", ".join(f"public.{t}" for t in NEW_TABLES)
    op.execute(
        f"""
        DO $$
        DECLARE r text;
        BEGIN
          FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
            IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
              EXECUTE format('REVOKE ALL ON {tables} FROM %I', r);
            END IF;
          END LOOP;
        END $$;
        """
    )
    # Private bucket + per-user folder policies. Only on Supabase (storage schema present).
    op.execute(
        """
        DO $$
        BEGIN
          IF to_regclass('storage.buckets') IS NULL THEN
            RAISE NOTICE 'storage schema not found; skipping bucket setup';
            RETURN;
          END IF;
          BEGIN
          INSERT INTO storage.buckets (id, name, public, file_size_limit)
          VALUES ('uploads', 'uploads', false, 10485760)
          ON CONFLICT (id) DO NOTHING;

          DROP POLICY IF EXISTS "buildmate uploads select own" ON storage.objects;
          DROP POLICY IF EXISTS "buildmate uploads insert own" ON storage.objects;
          DROP POLICY IF EXISTS "buildmate uploads delete own" ON storage.objects;

          CREATE POLICY "buildmate uploads select own" ON storage.objects
            FOR SELECT TO authenticated
            USING (bucket_id = 'uploads'
                   AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
          CREATE POLICY "buildmate uploads insert own" ON storage.objects
            FOR INSERT TO authenticated
            WITH CHECK (bucket_id = 'uploads'
                        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
          CREATE POLICY "buildmate uploads delete own" ON storage.objects
            FOR DELETE TO authenticated
            USING (bucket_id = 'uploads'
                   AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
          EXCEPTION WHEN insufficient_privilege THEN
            -- Some projects don't let the postgres role manage storage. The README explains
            -- how to create the bucket and policies from the dashboard instead.
            RAISE WARNING 'BuildMate: could not set up the uploads bucket (%). Set it up '
                          'from the dashboard, see README.', SQLERRM;
          END;
        END $$;
        """
    )


def downgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        op.execute(
            """
            DO $$
            BEGIN
              IF to_regclass('storage.objects') IS NOT NULL THEN
                DROP POLICY IF EXISTS "buildmate uploads select own" ON storage.objects;
                DROP POLICY IF EXISTS "buildmate uploads insert own" ON storage.objects;
                DROP POLICY IF EXISTS "buildmate uploads delete own" ON storage.objects;
              END IF;
            END $$;
            """
        )
    op.drop_index("ix_usage_records_user_id_created_at", table_name="usage_records")
    op.drop_table("usage_records")
    op.drop_index("ix_roadmaps_user_id_created_at", table_name="roadmaps")
    op.drop_table("roadmaps")
    op.drop_index("ix_quiz_questions_quiz_id_position", table_name="quiz_questions")
    op.drop_table("quiz_questions")
    op.drop_index("ix_quizzes_user_id_created_at", table_name="quizzes")
    op.drop_table("quizzes")
    op.drop_index("ix_uploaded_files_project_id", table_name="uploaded_files")
    op.drop_index("ix_uploaded_files_user_id_created_at", table_name="uploaded_files")
    op.drop_table("uploaded_files")
    with op.batch_alter_table("messages") as batch:
        batch.drop_column("attachments")
    op.drop_index("ix_conversations_project_id", table_name="conversations")
    with op.batch_alter_table("conversations") as batch:
        batch.drop_constraint("fk_conversations_project_id", type_="foreignkey")
        batch.drop_column("project_id")
        batch.drop_column("mode")
    op.drop_index("ix_projects_user_id_updated_at", table_name="projects")
    op.drop_table("projects")
    op.drop_table("user_settings")
    op.drop_table("profiles")
