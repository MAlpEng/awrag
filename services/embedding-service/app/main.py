from fastapi import FastAPI, HTTPException, Depends, Security
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from contextlib import asynccontextmanager
import logging
from typing import List
import psutil

from .models import EmbeddingRequest, EmbeddingResponse, HealthResponse
from .embedding import EmbeddingService
from .config import settings
from .auth import verify_api_key

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Global embedding service instance
embedding_service: EmbeddingService = None

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load model on startup, cleanup on shutdown"""
    global embedding_service

    logger.info("🚀 Starting RAGBox Embedding Service...")
    logger.info(f"   Model: {settings.MODEL_NAME}")
    logger.info(f"   Dimensions: {settings.EMBEDDING_DIMENSIONS}")
    logger.info(f"   Max Batch Size: {settings.MAX_BATCH_SIZE}")

    embedding_service = EmbeddingService()
    embedding_service.load_model()

    logger.info("✅ Embedding service ready!")

    yield

    logger.info("🛑 Shutting down embedding service...")
    embedding_service.cleanup()
    logger.info("✅ Shutdown complete")

app = FastAPI(
    title="RAGBox Embedding Service",
    description="Self-hosted embedding generation using sentence-transformers",
    version="1.0.0",
    lifespan=lifespan
)

security = HTTPBearer()

@app.get("/health", response_model=HealthResponse)
async def health_check():
    """
    Health check endpoint for monitoring
    Returns service status and resource usage
    """
    memory = psutil.virtual_memory()

    return HealthResponse(
        status="healthy" if embedding_service.model is not None else "unhealthy",
        model_loaded=embedding_service.model is not None,
        model_name=settings.MODEL_NAME,
        dimensions=settings.EMBEDDING_DIMENSIONS,
        memory_usage_mb=round(memory.used / 1024 / 1024, 2),
        memory_percent=memory.percent
    )

@app.post("/embed", response_model=EmbeddingResponse)
async def generate_embeddings(
    request: EmbeddingRequest,
    credentials: HTTPAuthorizationCredentials = Security(security)
):
    """
    Generate embeddings for input texts
    Requires Bearer token authentication
    """

    # Verify API key
    verify_api_key(credentials.credentials)

    # Validate request
    if not request.texts or len(request.texts) == 0:
        raise HTTPException(
            status_code=400,
            detail="No texts provided"
        )

    if len(request.texts) > settings.MAX_BATCH_SIZE:
        raise HTTPException(
            status_code=400,
            detail=f"Batch size {len(request.texts)} exceeds maximum {settings.MAX_BATCH_SIZE}"
        )

    # Generate embeddings
    try:
        embeddings = embedding_service.generate_embeddings(request.texts)

        return EmbeddingResponse(
            embeddings=embeddings,
            model=settings.MODEL_NAME,
            dimensions=settings.EMBEDDING_DIMENSIONS
        )
    except Exception as e:
        logger.error(f"Embedding generation failed: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Embedding generation failed: {str(e)}"
        )

@app.get("/")
async def root():
    """Root endpoint with service information"""
    return {
        "service": "RAGBox Embedding Service",
        "version": "1.0.0",
        "model": settings.MODEL_NAME,
        "dimensions": settings.EMBEDDING_DIMENSIONS,
        "max_batch_size": settings.MAX_BATCH_SIZE,
        "endpoints": {
            "health": "GET /health",
            "embed": "POST /embed (requires Authorization: Bearer <token>)"
        }
    }

