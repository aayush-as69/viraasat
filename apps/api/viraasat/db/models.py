"""Persistence for saved, shared workspaces and for public policy material.

Guest sessions never reach these tables. Private case data and public
sources live in separate tables with no foreign keys between them.
"""

from __future__ import annotations

import datetime as dt
import uuid

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, TSVECTOR
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

JSONType = JSON().with_variant(JSONB(), "postgresql")


def uid() -> str:
    return uuid.uuid4().hex


def now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


class Base(DeclarativeBase):
    pass


class Timestamped:
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=now, server_default=func.now())


# --------------------------------------------------------------------------- accounts


class User(Base, Timestamped):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    display_name: Mapped[str] = mapped_column(String(80), default="")
    is_policy_editor: Mapped[bool] = mapped_column(Boolean, default=False)
    is_policy_reviewer: Mapped[bool] = mapped_column(Boolean, default=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    closed_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))


class Session(Base, Timestamped):
    __tablename__ = "sessions"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # sha256 of the cookie token
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    csrf_token: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))


class Consent(Base, Timestamped):
    __tablename__ = "consents"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(32))
    revoked_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    __table_args__ = (CheckConstraint("kind in ('external_ai','speech','document_processing','sharing')", name="consent_kind"),)


class ProviderUsage(Base):
    __tablename__ = "provider_usage"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    day: Mapped[dt.date] = mapped_column(Date, index=True)
    subject: Mapped[str] = mapped_column(String(64))  # user id or 'guest:<hash>' or 'global'
    provider: Mapped[str] = mapped_column(String(32))
    calls: Mapped[int] = mapped_column(Integer, default=0)
    cost_paise: Mapped[int] = mapped_column(Integer, default=0)
    __table_args__ = (UniqueConstraint("day", "subject", "provider"),)


# --------------------------------------------------------------------------- workspaces


ROLES = ("owner", "coordinator", "helper", "viewer")
GRANT_SCOPES = ("balances", "claims", "files", "exports", "file", "claim")


class Workspace(Base, Timestamped):
    __tablename__ = "workspaces"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    name: Mapped[str] = mapped_column(String(80))
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    deleted_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    members: Mapped[list[Member]] = relationship(back_populates="workspace", cascade="all, delete-orphan")


class Member(Base, Timestamped):
    __tablename__ = "members"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(16))
    revoked_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    workspace: Mapped[Workspace] = relationship(back_populates="members")
    grants: Mapped[list[Grant]] = relationship(back_populates="member", cascade="all, delete-orphan")
    __table_args__ = (
        CheckConstraint("role in ('owner','coordinator','helper','viewer')", name="member_role"),
        UniqueConstraint("workspace_id", "user_id"),
    )


class Grant(Base, Timestamped):
    __tablename__ = "grants"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    member_id: Mapped[str] = mapped_column(ForeignKey("members.id", ondelete="CASCADE"), index=True)
    scope: Mapped[str] = mapped_column(String(16))
    resource_id: Mapped[str | None] = mapped_column(String(32))
    granted_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    revoked_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    member: Mapped[Member] = relationship(back_populates="grants")
    __table_args__ = (CheckConstraint("scope in ('balances','claims','files','exports','file','claim')", name="grant_scope"),)


class Invitation(Base, Timestamped):
    __tablename__ = "invitations"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    role: Mapped[str] = mapped_column(String(16))
    task_id: Mapped[str | None] = mapped_column(String(32))
    created_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    expires_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    used_by: Mapped[str | None] = mapped_column(String(32))
    revoked_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))


class ActivityLog(Base, Timestamped):
    __tablename__ = "activity_log"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    workspace_id: Mapped[str | None] = mapped_column(String(32), index=True)
    actor_user_id: Mapped[str | None] = mapped_column(String(32))
    action: Mapped[str] = mapped_column(String(48))
    target_type: Mapped[str | None] = mapped_column(String(24))
    target_id: Mapped[str | None] = mapped_column(String(32))


class IdempotencyKey(Base, Timestamped):
    __tablename__ = "idempotency_keys"
    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(32))
    endpoint: Mapped[str] = mapped_column(String(80))
    status_code: Mapped[int] = mapped_column(Integer)
    response: Mapped[dict] = mapped_column(JSONType)


# --------------------------------------------------------------------------- cases


class Case(Base, Timestamped):
    __tablename__ = "cases"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(80), default="")
    current_revision: Mapped[int] = mapped_column(Integer, default=0)
    release_id: Mapped[str] = mapped_column(String(64))
    sample: Mapped[bool] = mapped_column(Boolean, default=False)
    version: Mapped[int] = mapped_column(Integer, default=1)


class CasePerson(Base):
    __tablename__ = "case_people"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id", ondelete="CASCADE"), index=True)
    key: Mapped[str] = mapped_column(String(40))
    relation_to_user: Mapped[str] = mapped_column(String(24))
    label: Mapped[str] = mapped_column(String(60), default="")
    is_deceased: Mapped[bool] = mapped_column(Boolean, default=False)
    is_app_user: Mapped[bool] = mapped_column(Boolean, default=False)
    __table_args__ = (UniqueConstraint("case_id", "key"),)


class CaseAsset(Base):
    """Assets and leads of one case. Mirrors the current confirmed facts revision."""

    __tablename__ = "case_assets"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id", ondelete="CASCADE"), index=True)
    key: Mapped[str] = mapped_column(String(40))
    category: Mapped[str] = mapped_column(String(24))
    product: Mapped[str] = mapped_column(String(32))
    institution_id: Mapped[str] = mapped_column(String(40))
    institution_name: Mapped[str] = mapped_column(String(120), default="")
    lead_status: Mapped[str] = mapped_column(String(16))
    linked_asset_key: Mapped[str | None] = mapped_column(String(40))
    __table_args__ = (UniqueConstraint("case_id", "key"),)


class ClaimRole(Base):
    __tablename__ = "claim_roles"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id", ondelete="CASCADE"), index=True)
    asset_key: Mapped[str] = mapped_column(String(40))
    person_key: Mapped[str] = mapped_column(String(40))
    role: Mapped[str] = mapped_column(String(24))
    __table_args__ = (UniqueConstraint("case_id", "asset_key", "person_key", "role"),)


class FactRevision(Base, Timestamped):
    """Append-only. A correction creates a new revision; old ones are never changed."""

    __tablename__ = "fact_revisions"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id", ondelete="CASCADE"), index=True)
    revision: Mapped[int] = mapped_column(Integer)
    facts: Mapped[dict] = mapped_column(JSONType)
    fingerprint: Mapped[str] = mapped_column(String(64))
    created_by: Mapped[str] = mapped_column(String(32))
    note: Mapped[str] = mapped_column(String(200), default="")
    __table_args__ = (UniqueConstraint("case_id", "revision"),)


class PlanSnapshot(Base, Timestamped):
    __tablename__ = "plan_snapshots"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id", ondelete="CASCADE"), index=True)
    revision: Mapped[int] = mapped_column(Integer)
    release_id: Mapped[str] = mapped_column(String(64))
    release_version: Mapped[str] = mapped_column(String(32))
    as_of: Mapped[dt.date] = mapped_column(Date)
    plan: Mapped[dict] = mapped_column(JSONType)
    fingerprint: Mapped[str] = mapped_column(String(64))
    stale_reason: Mapped[str | None] = mapped_column(String(48))


CLAIM_STAGES = (
    "preparing",
    "ready_for_review",
    "submitted",
    "acknowledged",
    "more_information_requested",
    "resubmitted",
    "under_review",
    "rejected",
    "escalated",
    "partially_settled",
    "settled",
    "closed",
    "reopened",
)


class Claim(Base, Timestamped):
    __tablename__ = "claims"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id", ondelete="CASCADE"), index=True)
    asset_key: Mapped[str] = mapped_column(String(40))
    stage: Mapped[str] = mapped_column(String(32), default="preparing")
    responsible_member_id: Mapped[str | None] = mapped_column(String(32))
    private_notes: Mapped[str] = mapped_column(Text, default="")
    redacted_reference: Mapped[str] = mapped_column(String(40), default="")
    plan_snapshot_id: Mapped[str | None] = mapped_column(ForeignKey("plan_snapshots.id"))
    readiness: Mapped[str] = mapped_column(String(24), default="not_ready")  # family's own preparation
    authority_review: Mapped[str] = mapped_column(String(24), default="not_needed")  # professional review state
    version: Mapped[int] = mapped_column(Integer, default=1)
    updated_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)
    __table_args__ = (UniqueConstraint("case_id", "asset_key"),)


class ClaimEvent(Base, Timestamped):
    """Append-only status history. Corrections are new events that point at the one they correct."""

    __tablename__ = "claim_events"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    claim_id: Mapped[str] = mapped_column(ForeignKey("claims.id", ondelete="CASCADE"), index=True)
    seq: Mapped[int] = mapped_column(Integer)
    from_stage: Mapped[str | None] = mapped_column(String(32))
    to_stage: Mapped[str] = mapped_column(String(32))
    event_date: Mapped[dt.date] = mapped_column(Date)
    reported_by: Mapped[str] = mapped_column(String(32))
    verification: Mapped[str] = mapped_column(String(24))  # user_reported | institution_verified
    evidence_document_id: Mapped[str | None] = mapped_column(String(32))
    corrects_event_id: Mapped[str | None] = mapped_column(String(32))
    note: Mapped[str] = mapped_column(String(400), default="")
    __table_args__ = (
        UniqueConstraint("claim_id", "seq"),
        CheckConstraint("verification in ('user_reported','institution_verified')", name="event_verification"),
    )


class Task(Base, Timestamped):
    __tablename__ = "tasks"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id", ondelete="CASCADE"), index=True)
    claim_id: Mapped[str | None] = mapped_column(ForeignKey("claims.id", ondelete="SET NULL"))
    title: Mapped[str] = mapped_column(String(160))
    detail: Mapped[str] = mapped_column(Text, default="")
    assignee_member_id: Mapped[str | None] = mapped_column(ForeignKey("members.id", ondelete="SET NULL"), index=True)
    document_key: Mapped[str | None] = mapped_column(String(120))
    due_on: Mapped[dt.date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(16), default="open")
    created_by: Mapped[str] = mapped_column(String(32))
    completed_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    version: Mapped[int] = mapped_column(Integer, default=1)


class Comment(Base, Timestamped):
    __tablename__ = "comments"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    task_id: Mapped[str] = mapped_column(ForeignKey("tasks.id", ondelete="CASCADE"), index=True)
    author_user_id: Mapped[str] = mapped_column(String(32))
    body: Mapped[str] = mapped_column(String(2000))


class Document(Base, Timestamped):
    """Metadata only. File bytes, if any, are in DocumentFile, encrypted."""

    __tablename__ = "documents"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id", ondelete="CASCADE"), index=True)
    doc_type: Mapped[str] = mapped_column(String(64))
    concerns_person_key: Mapped[str] = mapped_column(String(64))
    label: Mapped[str] = mapped_column(String(120), default="")
    status: Mapped[str] = mapped_column(String(24), default="missing")
    file_location: Mapped[str] = mapped_column(String(16), default="none")  # none | device | server
    updated_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)
    version: Mapped[int] = mapped_column(Integer, default=1)
    __table_args__ = (
        UniqueConstraint("case_id", "doc_type", "concerns_person_key"),
        CheckConstraint(
            "status in ('missing','have_paper','attached','needs_checking','replaced','expired','not_applicable','checked')",
            name="document_status",
        ),
    )


class DocumentFile(Base, Timestamped):
    __tablename__ = "document_files"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    document_id: Mapped[str] = mapped_column(ForeignKey("documents.id", ondelete="CASCADE"), index=True)
    storage_key: Mapped[str] = mapped_column(String(80))
    mime: Mapped[str] = mapped_column(String(40))
    size: Mapped[int] = mapped_column(Integer)
    sha256: Mapped[str] = mapped_column(String(64))
    pages: Mapped[int | None] = mapped_column(Integer)
    quarantined: Mapped[bool] = mapped_column(Boolean, default=False)
    shared_by: Mapped[str] = mapped_column(String(32))
    deleted_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))


class DocumentRequirementLink(Base):
    """Many-to-many: one document can satisfy requirements in several claims."""

    __tablename__ = "document_requirement_links"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    document_id: Mapped[str] = mapped_column(ForeignKey("documents.id", ondelete="CASCADE"), index=True)
    claim_id: Mapped[str] = mapped_column(ForeignKey("claims.id", ondelete="CASCADE"), index=True)
    requirement_key: Mapped[str] = mapped_column(String(120))
    group_id: Mapped[str] = mapped_column(String(40))
    __table_args__ = (UniqueConstraint("document_id", "claim_id", "requirement_key"),)


class Reminder(Base, Timestamped):
    __tablename__ = "reminders"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id", ondelete="CASCADE"), index=True)
    claim_id: Mapped[str | None] = mapped_column(ForeignKey("claims.id", ondelete="CASCADE"))
    title: Mapped[str] = mapped_column(String(160))
    remind_on: Mapped[dt.date] = mapped_column(Date)
    kind: Mapped[str] = mapped_column(String(24), default="family_reminder")
    source_letter_id: Mapped[str | None] = mapped_column(String(32))
    snoozed_until: Mapped[dt.date | None] = mapped_column(Date)
    done_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[str] = mapped_column(String(32))
    __table_args__ = (CheckConstraint("kind in ('family_reminder','institution_stated_date')", name="reminder_kind"),)


class Letter(Base, Timestamped):
    __tablename__ = "letters"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id", ondelete="CASCADE"), index=True)
    claim_id: Mapped[str | None] = mapped_column(ForeignKey("claims.id", ondelete="SET NULL"))
    issuer: Mapped[str] = mapped_column(String(120))
    received_on: Mapped[dt.date | None] = mapped_column(Date)
    text: Mapped[str] = mapped_column(Text)
    analysis: Mapped[dict] = mapped_column(JSONType)
    confirmed: Mapped[bool] = mapped_column(Boolean, default=False)


# --------------------------------------------------------------------------- public material (no private data)


class Source(Base, Timestamped):
    __tablename__ = "sources"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    publisher: Mapped[str] = mapped_column(String(120))
    title: Mapped[str] = mapped_column(String(240))
    url: Mapped[str] = mapped_column(String(600))
    kind: Mapped[str] = mapped_column(String(16))  # listing | document
    scope: Mapped[str] = mapped_column(String(64))
    allowlisted: Mapped[bool] = mapped_column(Boolean, default=True)
    parent_id: Mapped[str | None] = mapped_column(String(64))
    last_success_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    last_hash: Mapped[str | None] = mapped_column(String(64))


class SourceCheck(Base, Timestamped):
    __tablename__ = "source_checks"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    source_id: Mapped[str] = mapped_column(ForeignKey("sources.id", ondelete="CASCADE"), index=True)
    method: Mapped[str] = mapped_column(String(16))  # automated | manual_upload
    outcome: Mapped[str] = mapped_column(String(24))  # fetched_unchanged | fetched_changed | fetch_error | blocked | not_allowlisted | manual
    http_status: Mapped[int | None] = mapped_column(Integer)
    content_hash: Mapped[str | None] = mapped_column(String(64))
    final_url: Mapped[str | None] = mapped_column(String(600))
    error: Mapped[str | None] = mapped_column(String(300))
    passages_matched: Mapped[int | None] = mapped_column(Integer)
    passages_missing: Mapped[int | None] = mapped_column(Integer)
    form_references: Mapped[list | None] = mapped_column(JSONType)


class SourceSnapshot(Base, Timestamped):
    __tablename__ = "source_snapshots"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    source_id: Mapped[str] = mapped_column(ForeignKey("sources.id", ondelete="CASCADE"), index=True)
    content_hash: Mapped[str] = mapped_column(String(64))
    text: Mapped[str] = mapped_column(Text)
    links: Mapped[list] = mapped_column(JSONType, default=list)


class PublicPassage(Base, Timestamped):
    """Approved public passages for retrieval. Private records never enter this table."""

    __tablename__ = "public_passages"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    release_id: Mapped[str] = mapped_column(String(64), index=True)
    citation_id: Mapped[str] = mapped_column(String(64))
    issuer: Mapped[str] = mapped_column(String(64))
    category: Mapped[str] = mapped_column(String(24))
    product: Mapped[str] = mapped_column(String(32))
    jurisdiction: Mapped[str] = mapped_column(String(8))
    document_status: Mapped[str] = mapped_column(String(16))
    effective_date: Mapped[dt.date | None] = mapped_column(Date)
    text: Mapped[str] = mapped_column(Text)
    tsv = mapped_column(TSVECTOR().with_variant(Text(), "sqlite"))
    __table_args__ = (Index("ix_public_passages_tsv", "tsv", postgresql_using="gin"),)


class PolicyRelease(Base, Timestamped):
    __tablename__ = "policy_releases"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    release_id: Mapped[str] = mapped_column(String(64), index=True)
    version: Mapped[str] = mapped_column(String(32))
    mode: Mapped[str] = mapped_column(String(8))
    status: Mapped[str] = mapped_column(String(16))
    document: Mapped[dict] = mapped_column(JSONType)
    created_by: Mapped[str] = mapped_column(String(32))
    __table_args__ = (UniqueConstraint("release_id", "version"),)


class PolicyReleaseEvent(Base, Timestamped):
    __tablename__ = "policy_release_events"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    policy_release_id: Mapped[str] = mapped_column(ForeignKey("policy_releases.id", ondelete="CASCADE"), index=True)
    from_status: Mapped[str | None] = mapped_column(String(16))
    to_status: Mapped[str] = mapped_column(String(16))
    actor_user_id: Mapped[str] = mapped_column(String(32))
    note: Mapped[str] = mapped_column(String(400), default="")
    test_environment: Mapped[bool] = mapped_column(Boolean, default=False)
