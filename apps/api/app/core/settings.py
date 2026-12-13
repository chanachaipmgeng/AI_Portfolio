from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    cors_origins: str = "http://localhost:4200,http://localhost"

    jwt_secret: str = "change-me-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expires_seconds: int = 3600
    admin_email: str = "admin@example.com"
    admin_password: str = "change-me"

    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_db: str = "ai_portfolio"
    postgres_user: str = "ai_portfolio"
    postgres_password: str = "change-me"

    neo4j_uri: str = "bolt://localhost:7687"
    neo4j_user: str = "neo4j"
    neo4j_password: str = "change-me"

    redis_url: str = "redis://localhost:6379/0"
    chat_rate_limit_per_minute: int = 5
    stt_rate_limit_per_minute: int = 10
    tts_rate_limit_per_minute: int = 12
    face_login_rate_limit_per_minute: int = 10
    face_match_threshold: float = 0.55
    semantic_cache_similarity_threshold: float = 0.92
    # Listwise rerank of the top fused hits. Off unless RAG_RERANK=1.
    rag_rerank: bool = False

    google_api_key: str = ""
    # Shared ai-core-service cutover (Phase 1). Resolved URL + API key must both be set.
    # Prefer explicit AI_CORE_URL; else AI_CORE_MGMT_URL → {mgmt}/v1/core/gateway.
    ai_core_url: str = ""
    ai_core_mgmt_url: str = ""
    ai_core_api_key: str = ""
    # When ai-core cannot serve a call (unreachable, 5xx, unconfigured provider, local-hash
    # embeddings) fall back to this API's own provider keys for that call only.
    ai_core_direct_fallback: bool = True

    # Free AI Studio keys have no Pro quota; 3.6 Flash streams the first token in ~1.5 s.
    gemini_model: str = "gemini-3.6-flash"
    # Query rewrite / rerank / follow-up chips: ~1 s, separate per-model RPM bucket.
    gemini_light_model: str = "gemini-3.5-flash-lite"
    # Voice STT. Dedicated transcription model; audio-capable Flash models follow in the cascade.
    gemini_stt_model: str = "gemini-3.5-transcribe"
    # Speech for GraphRAG answers. Not Gemini Live — text in, PCM out.
    gemini_tts_model: str = "gemini-3.1-flash-tts-preview"
    gemini_tts_voice: str = "Kore"
    elevenlabs_api_key: str = ""
    elevenlabs_voice_id: str = "21m00Tcm4TlvDq8ikWAM"
    tts_provider: str = "auto"  # auto | gemini | elevenlabs
    embedding_provider: str = "auto"  # auto | google | local
    dense_backend: str = "neo4j"  # neo4j | pgvector
    kafka_enabled: bool = False
    kafka_bootstrap_servers: str = "kafka:9092"
    generator_backend: str = "raw"  # raw | genkit
    embedding_model: str = "gemini-embedding-001"

    # OpenAI Whisper STT fallback for chat Voice (optional; Gemini preferred when GOOGLE_API_KEY set)
    openai_api_key: str = ""
    whisper_model: str = "whisper-1"
    stt_max_bytes: int = 4 * 1024 * 1024

    media_root: str = "/app/media"
    media_url_prefix: str = "/media"
    media_max_bytes: int = 20 * 1024 * 1024

    @property
    def database_url(self) -> str:
        return (
            f"postgresql+asyncpg://{self.postgres_user}:{self.postgres_password}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_db}"
        )

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def media_root_path(self) -> Path:
        return Path(self.media_root)


@lru_cache
def get_settings() -> Settings:
    return Settings()
