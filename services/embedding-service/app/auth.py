from fastapi import HTTPException, status
from .config import settings
import secrets

def verify_api_key(api_key: str):
    """
    Verify API key using constant-time comparison
    Raises HTTPException if invalid
    """
    if not secrets.compare_digest(api_key, settings.API_KEY):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid API key",
            headers={"WWW-Authenticate": "Bearer"}
        )

