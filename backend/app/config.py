from pydantic import AliasChoices, Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    neo4j_uri: str = "bolt://localhost:7687"
    neo4j_user: str = "neo4j"
    neo4j_password: str = "change_this_password"
    knowledge_dir: str = "../knowledge"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    authoring_enabled: bool = Field(
        default=False,
        validation_alias=AliasChoices("BJJDL_AUTHORING_ENABLED", "authoring_enabled"),
    )
    authoring_token: SecretStr | None = Field(
        default=None,
        validation_alias=AliasChoices("BJJDL_AUTHORING_TOKEN", "authoring_token"),
    )
    authoring_workspace_dir: str = Field(
        default="/var/lib/bjjdl/workspaces",
        validation_alias=AliasChoices("BJJDL_AUTHORING_WORKSPACE_DIR", "authoring_workspace_dir"),
    )
    authoring_trusted_networks: str = Field(
        default="127.0.0.1/32,::1/128,172.16.0.0/12",
        validation_alias=AliasChoices(
            "BJJDL_AUTHORING_TRUSTED_NETWORKS", "authoring_trusted_networks"
        ),
    )
    authoring_max_request_bytes: int = Field(
        default=1_048_576,
        ge=1024,
        le=10_485_760,
        validation_alias=AliasChoices(
            "BJJDL_AUTHORING_MAX_REQUEST_BYTES", "authoring_max_request_bytes"
        ),
    )
    authoring_timeout_seconds: float = Field(
        default=10.0,
        gt=0,
        le=60,
        validation_alias=AliasChoices(
            "BJJDL_AUTHORING_TIMEOUT_SECONDS", "authoring_timeout_seconds"
        ),
    )

    model_config = SettingsConfigDict(env_file=".env", extra="ignore", populate_by_name=True)

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
