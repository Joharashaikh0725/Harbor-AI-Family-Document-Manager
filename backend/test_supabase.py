from pathlib import Path
from dotenv import load_dotenv
from supabase import create_client
import os

load_dotenv(Path(__file__).parent / ".env")

url = os.getenv("SUPABASE_URL")
key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

if not url or not key:
    raise ValueError("Supabase URL or key is missing in .env")

supabase = create_client(url, key)

buckets = supabase.storage.list_buckets()

print("Supabase connected successfully!")
print("Storage buckets:")
for bucket in buckets:
    print("-", bucket.name)