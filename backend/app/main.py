"""Harbor backend. Run from the backend folder:  uvicorn app.main:app --reload"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import reminders
from .config import settings
from .db import get_client
from .routers import documents, family, members, notifications, search

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("harbor")


def _daily_job():
    try:
        log.info("Daily reminder check: %s new", reminders.run(get_client()))
    except Exception:
        log.exception("Daily reminder check failed")


@asynccontextmanager
async def lifespan(app: FastAPI):
    sched = None
    if settings.scheduler_on:
        try:
            from apscheduler.schedulers.background import BackgroundScheduler

            sched = BackgroundScheduler(timezone=settings.timezone)
            sched.add_job(_daily_job, "cron", hour=settings.reminder_hour, minute=0, id="daily-reminders", replace_existing=True)
            sched.start()
            log.info("Daily reminders scheduled for %02d:00 (%s)", settings.reminder_hour, settings.timezone)
        except Exception:
            log.exception("Could not start the scheduler. Use POST /api/internal/run-reminders from an outside cron instead.")
    yield
    if sched:
        sched.shutdown(wait=False)


app = FastAPI(title="Harbor: AI Family Document Manager", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware, allow_origins=settings.origins, allow_methods=["*"], allow_headers=["*"],
)


@app.get("/api/health")
def health():
    return {"ok": True}


for r in (family.router, members.router, documents.router, search.router, notifications.router):
    app.include_router(r)

# serve the website from the same server (keep this last so it never hides an /api route)
if settings.frontend_dir.exists():
    app.mount("/", StaticFiles(directory=str(settings.frontend_dir), html=True), name="frontend")
