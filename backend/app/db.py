from collections.abc import Generator
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings
from app.models import Base
from app.seed import load_seed_if_empty

_engine: Engine | None = None
_session_factory: sessionmaker[Session] | None = None


def get_engine() -> Engine:
    global _engine
    if _engine is None:
        settings = get_settings()
        connect_args: dict = {}
        if settings.resolved_database_url.startswith("sqlite"):
            connect_args["check_same_thread"] = False
        _engine = create_engine(
            settings.resolved_database_url,
            connect_args=connect_args,
        )
    return _engine


def get_session_factory() -> sessionmaker[Session]:
    global _session_factory
    if _session_factory is None:
        _session_factory = sessionmaker(autocommit=False, autoflush=False, bind=get_engine())
    return _session_factory


def get_db() -> Generator[Session, None, None]:
    session = get_session_factory()()
    try:
        yield session
    finally:
        session.close()


def init_db() -> None:
    """Create tables and load seed data when the database is empty."""
    engine = get_engine()
    Base.metadata.create_all(bind=engine)

    session = get_session_factory()()
    try:
        load_seed_if_empty(session)
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def database_file_path() -> Path | None:
    """Return the SQLite file path when using a file-backed database."""
    url = get_settings().resolved_database_url
    if not url.startswith("sqlite:///"):
        return None
    path_str = url.removeprefix("sqlite:///")
    if path_str == ":memory:":
        return None
    return Path(path_str)
