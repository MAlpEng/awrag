from sentence_transformers import SentenceTransformer
import torch
import logging
from typing import List
import gc

logger = logging.getLogger(__name__)

class EmbeddingService:
    """Service for generating embeddings using sentence-transformers"""

    def __init__(self):
        self.model = None
        self.device = "cpu"  # CPU-only for production stability

    def load_model(self):
        """Load model once at startup"""
        try:
            logger.info(f"Loading model on {self.device}...")

            self.model = SentenceTransformer(
                "sentence-transformers/paraphrase-multilingual-mpnet-base-v2",
                device=self.device
            )

            # Optimize for inference
            self.model.eval()

            # Test embedding to ensure model works
            test_embedding = self.model.encode(["test"], show_progress_bar=False)
            logger.info(f"Model loaded successfully. Test embedding shape: {test_embedding.shape}")

        except Exception as e:
            logger.error(f"Failed to load model: {str(e)}")
            raise

    def generate_embeddings(self, texts: List[str]) -> List[List[float]]:
        """Generate embeddings for batch of texts"""
        if self.model is None:
            raise RuntimeError("Model not loaded")

        try:
            # Generate embeddings with optimizations
            embeddings = self.model.encode(
                texts,
                batch_size=32,  # Process in smaller batches for memory efficiency
                show_progress_bar=False,
                convert_to_numpy=True,
                normalize_embeddings=False  # Let pgvector handle normalization
            )

            # Convert to list of lists for JSON serialization
            embeddings_list = embeddings.tolist()

            logger.info(f"Generated {len(embeddings_list)} embeddings")
            return embeddings_list

        except Exception as e:
            logger.error(f"Embedding generation error: {str(e)}")
            raise

    def cleanup(self):
        """Cleanup resources on shutdown"""
        if self.model is not None:
            del self.model
            self.model = None
            gc.collect()
            torch.cuda.empty_cache() if torch.cuda.is_available() else None

