from fastapi import FastAPI
from app.routes.inference import router as inference_router

app = FastAPI(
    title="Personal Messenger AI — Python Inference Service",
    version="1.0.0",
)

app.include_router(inference_router)
