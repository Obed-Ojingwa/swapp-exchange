from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str
    supabase_url: str
    supabase_anon_key: str
    frontend_origins: str = "https://swapp-exchange.vercel.app"
    default_region: str = "NG"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    @property
    def origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.frontend_origins.split(",") if o.strip()]


settings = Settings()
