"""
Celery application configuration.
"""
from celery import Celery
from celery.schedules import crontab

from app.core.config import settings

celery_app = Celery(
    "stock_market_workers",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND,
    include=[
        "app.workers.tasks.market_data",
        "app.workers.tasks.predictions",
        "app.workers.tasks.signals",
        "app.workers.tasks.news",
        "app.workers.tasks.notifications",
        "app.workers.tasks.maintenance",
    ],
)

# Configuration
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="Asia/Kolkata",
    enable_utc=True,
    task_track_started=settings.CELERY_TASK_TRACK_STARTED,
    task_time_limit=settings.CELERY_TASK_TIME_LIMIT,
    worker_prefetch_multiplier=settings.CELERY_WORKER_PREFETCH_MULTIPLIER,
    worker_max_tasks_per_child=100,
    result_expires=3600,
    task_routes={
        "app.workers.tasks.market_data.*": {"queue": "market_data"},
        "app.workers.tasks.predictions.*": {"queue": "predictions"},
        "app.workers.tasks.signals.*": {"queue": "signals"},
        "app.workers.tasks.news.*": {"queue": "news"},
        "app.workers.tasks.notifications.*": {"queue": "notifications"},
        "app.workers.tasks.maintenance.*": {"queue": "maintenance"},
    },
    beat_schedule={
        # Market data updates (during market hours)
        "update-market-data-1m": {
            "task": "app.workers.tasks.market_data.update_market_data",
            "schedule": crontab(minute="*", hour="9-15", day_of_week="mon-fri"),
            "args": ("1m",),
            "options": {"queue": "market_data"},
        },
        "update-market-data-5m": {
            "task": "app.workers.tasks.market_data.update_market_data",
            "schedule": crontab(minute="*/5", hour="9-15", day_of_week="mon-fri"),
            "args": ("5m",),
            "options": {"queue": "market_data"},
        },
        "update-market-data-15m": {
            "task": "app.workers.tasks.market_data.update_market_data",
            "schedule": crontab(minute="*/15", hour="9-15", day_of_week="mon-fri"),
            "args": ("15m",),
            "options": {"queue": "market_data"},
        },
        "update-market-data-1h": {
            "task": "app.workers.tasks.market_data.update_market_data",
            "schedule": crontab(minute=0, hour="9-15", day_of_week="mon-fri"),
            "args": ("1h",),
            "options": {"queue": "market_data"},
        },
        "update-daily-data": {
            "task": "app.workers.tasks.market_data.update_daily_data",
            "schedule": crontab(minute=30, hour=16, day_of_week="mon-fri"),  # After market close
            "options": {"queue": "market_data"},
        },

        # Prediction generation
        "generate-predictions-5m": {
            "task": "app.workers.tasks.predictions.generate_predictions",
            "schedule": crontab(minute="*/5", hour="9-15", day_of_week="mon-fri"),
            "args": ("5m",),
            "options": {"queue": "predictions"},
        },
        "generate-predictions-15m": {
            "task": "app.workers.tasks.predictions.generate_predictions",
            "schedule": crontab(minute="*/15", hour="9-15", day_of_week="mon-fri"),
            "args": ("15m",),
            "options": {"queue": "predictions"},
        },
        "generate-predictions-30m": {
            "task": "app.workers.tasks.predictions.generate_predictions",
            "schedule": crontab(minute="*/30", hour="9-15", day_of_week="mon-fri"),
            "args": ("30m",),
            "options": {"queue": "predictions"},
        },
        "generate-predictions-1h": {
            "task": "app.workers.tasks.predictions.generate_predictions",
            "schedule": crontab(minute=0, hour="9-15", day_of_week="mon-fri"),
            "args": ("1h",),
            "options": {"queue": "predictions"},
        },
        "generate-predictions-intraday": {
            "task": "app.workers.tasks.predictions.generate_predictions",
            "schedule": crontab(minute=0, hour=9, day_of_week="mon-fri"),
            "args": ("intraday",),
            "options": {"queue": "predictions"},
        },
        "generate-predictions-next-session": {
            "task": "app.workers.tasks.predictions.generate_predictions",
            "schedule": crontab(minute=30, hour=15, day_of_week="mon-fri"),
            "args": ("next_session",),
            "options": {"queue": "predictions"},
        },

        # Signal generation
        "generate-signals": {
            "task": "app.workers.tasks.signals.generate_signals",
            "schedule": crontab(minute="*/5", hour="9-15", day_of_week="mon-fri"),
            "options": {"queue": "signals"},
        },
        "check-signal-expirations": {
            "task": "app.workers.tasks.signals.check_signal_expirations",
            "schedule": crontab(minute="*", hour="9-15", day_of_week="mon-fri"),
            "options": {"queue": "signals"},
        },
        "check-signal-outcomes": {
            "task": "app.workers.tasks.signals.check_signal_outcomes",
            "schedule": crontab(minute="*/15", hour="9-16", day_of_week="mon-fri"),
            "options": {"queue": "signals"},
        },

        # News fetching
        "fetch-news": {
            "task": "app.workers.tasks.news.fetch_news",
            "schedule": crontab(minute="*/15"),  # Every 15 minutes
            "options": {"queue": "news"},
        },
        "update-news-sentiment": {
            "task": "app.workers.tasks.news.update_sentiment_analysis",
            "schedule": crontab(minute=0, hour="*/4"),  # Every 4 hours
            "options": {"queue": "news"},
        },

        # Notifications
        "deliver-notifications": {
            "task": "app.workers.tasks.notifications.deliver_pending_notifications",
            "schedule": crontab(minute="*"),  # Every minute
            "options": {"queue": "notifications"},
        },
        "deliver-scheduled-notifications": {
            "task": "app.workers.tasks.notifications.deliver_scheduled_notifications",
            "schedule": crontab(minute="*"),  # Every minute
            "options": {"queue": "notifications"},
        },

        # Maintenance
        "cleanup-old-data": {
            "task": "app.workers.tasks.maintenance.cleanup_old_data",
            "schedule": crontab(minute=0, hour=3),  # 3 AM daily
            "options": {"queue": "maintenance"},
        },
        "retrain-models-weekly": {
            "task": "app.workers.tasks.maintenance.retrain_models",
            "schedule": crontab(minute=0, hour=2, day_of_week=0),  # Sunday 2 AM
            "options": {"queue": "maintenance"},
        },
        "update-instruments": {
            "task": "app.workers.tasks.maintenance.update_instruments",
            "schedule": crontab(minute=0, hour=6, day_of_week=1),  # Monday 6 AM
            "options": {"queue": "maintenance"},
        },
    },
)

# Auto-discover tasks
celery_app.autodiscover_tasks()


@celery_app.task(bind=True, ignore_result=True)
def debug_task(self):
    """Debug task."""
    print(f"Request: {self.request!r}")