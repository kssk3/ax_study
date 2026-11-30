from fastapi import FastAPI, Request

app = FastAPI()

@app.middleware("http")
async def simple_log_middleware(request: Request, call_next):
    print("request")
    
    res = call_next(request)
    
    print("response")
    return res