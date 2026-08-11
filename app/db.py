from motor.motor_asyncio import AsyncIOMotorClient
from app.config import settings

client: AsyncIOMotorClient = None
db = None


async def connect_db():
    global client, db
    settings.validate()
    uri = settings.MONGODB_URI
    if "readPreference" not in uri:
        delimiter = "&" if "?" in uri else "?"
        uri = f"{uri}{delimiter}readPreference=primaryPreferred&retryWrites=true"

    max_retries = 3
    for attempt in range(1, max_retries + 1):
        try:
            client = AsyncIOMotorClient(
                uri,
                serverSelectionTimeoutMS=10000,
            )
            db = client[settings.MONGODB_DB_NAME]
            await client.server_info()
            print(f"Connected successfully to MongoDB Atlas (Database: {settings.MONGODB_DB_NAME})")
            return
        except Exception as e:
            if attempt == max_retries:
                print(f"MongoDB connection failed after {max_retries} attempts: {e}")
                raise e
            print(f"MongoDB connection attempt {attempt} failed ({e}). Retrying in 2 seconds...")
            import asyncio
            await asyncio.sleep(2)


async def close_db():
    global client
    if client:
        client.close()


def get_claims_collection():
    return db["claims"]


def get_audit_collection():
    return db["audit_log"]


def get_users_collection():
    return db["users"]
