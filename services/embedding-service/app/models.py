from pydantic import BaseModel, Field
from typing import List

class EmbeddingRequest(BaseModel):
    """Request model for embedding generation"""
    texts: List[str] = Field(
        ...,
        description="List of texts to embed",
        min_length=1,
        max_length=64
    )

class EmbeddingResponse(BaseModel):
    """Response model for embedding generation"""
    embeddings: List[List[float]] = Field(..., description="Generated embeddings")
    model: str = Field(..., description="Model name used")
    dimensions: int = Field(..., description="Embedding dimensions")

class HealthResponse(BaseModel):
    """Health check response model"""
    status: str
    model_loaded: bool
    model_name: str
    dimensions: int
    memory_usage_mb: float
    memory_percent: float

