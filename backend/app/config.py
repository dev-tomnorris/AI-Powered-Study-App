from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=("../.env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "sqlite:///./data/study.db"
    ollama_base_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "llama3.2"
    cors_origins: str = "http://127.0.0.1:5173,http://localhost:5173"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def resolved_database_url(self) -> str:
        """Resolve SQLite paths relative to backend/ regardless of process cwd."""
        url = self.database_url
        if not url.startswith("sqlite:///"):
            return url

        path_str = url.removeprefix("sqlite:///")
        if path_str == ":memory:":
            return url

        path = Path(path_str)
        if path.is_absolute():
            path.parent.mkdir(parents=True, exist_ok=True)
            return f"sqlite:///{path.as_posix()}"

        relative = path_str[2:] if path_str.startswith("./") else path_str
        if relative.startswith("backend/"):
            resolved = (BACKEND_DIR.parent / relative).resolve()
        else:
            resolved = (BACKEND_DIR / relative).resolve()

        resolved.parent.mkdir(parents=True, exist_ok=True)
        return f"sqlite:///{resolved.as_posix()}"


@lru_cache
def get_settings() -> Settings:
    return Settings()
