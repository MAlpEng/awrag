from pydantic_settings import BaseSettings
from pathlib import Path

class Settings(BaseSettings):
    """Application configuration"""

    # Model configuration
    MODEL_NAME: str = "sentence-transformers/paraphrase-multilingual-mpnet-base-v2"
    EMBEDDING_DIMENSIONS: int = 768
    MAX_BATCH_SIZE: int = 64  # Optimized for 2GB RAM

    # Security
    API_KEY: str

    # Server configuration
    HOST: str = "127.0.0.1"  # localhost only
    PORT: int = 8000
    WORKERS: int = 1  # Single worker for CPU-only server

    # Model cache
    HF_HOME: str = str(Path.home() / ".cache" / "huggingface")

    class Config:
        env_file = ".env"
        case_sensitive = True

settings = Settings()
