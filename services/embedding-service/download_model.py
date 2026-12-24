from sentence_transformers import SentenceTransformer
import os

print(f"HF_HOME: {os.getenv('HF_HOME')}")
print("Downloading model...")
model = SentenceTransformer('sentence-transformers/paraphrase-multilingual-mpnet-base-v2')
print("✅ Model downloaded successfully!")
print(f"Model location: {os.getenv('HF_HOME')}")
