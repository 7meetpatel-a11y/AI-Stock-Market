"""
News collection and sentiment analysis service.
"""
from datetime import datetime, UTC, timedelta
from typing: List, Dict, Optional, Any
from decimal import Decimal
import asyncio
import hashlib
import httpx
import feedparser
from bs4 import BeautifulSoup

from app.core.config import settings
from app.core.logging import get_logger
from app.models.news import NewsArticle, NewsCategory, NewsSentiment, NewsImpact, NewsSource, NewsSentimentAnalysis
from app.models.market import Instrument

logger = get_logger(__name__)


class NewsService:
    """Service for fetching, processing, and analyzing financial news."""

    def __init__(self):
        self.sources = self._load_sources()
        self.http_client = httpx.AsyncClient(timeout=30.0)

    def _load_sources(self) -> List[Dict[str, Any]]:
        """Load configured news sources."""
        return [
            {
                "name": "moneycontrol",
                "display_name": "Moneycontrol",
                "base_url": "https://www.moneycontrol.com",
                "rss_url": "https://www.moneycontrol.com/rss/latestnews.xml",
                "category": NewsCategory.GENERAL,
                "priority": 10,
            },
            {
                "name": "economic_times",
                "display_name": "Economic Times",
                "base_url": "https://economictimes.indiatimes.com",
                "rss_url": "https://economictimes.indiatimes.com/rssfeedsdefault.cms",
                "category": NewsCategory.GENERAL,
                "priority": 10,
            },
            {
                "name": "business_standard",
                "display_name": "Business Standard",
                "base_url": "https://www.business-standard.com",
                "rss_url": "https://www.business-standard.com/rss/latest.rss",
                "category": NewsCategory.GENERAL,
                "priority": 8,
            },
            {
                "name": "livemint",
                "display_name": "LiveMint",
                "base_url": "https://www.livemint.com",
                "rss_url": "https://www.livemint.com/rss/markets",
                "category": NewsCategory.GENERAL,
                "priority": 9,
            },
            {
                "name": "financial_express",
                "display_name": "Financial Express",
                "base_url": "https://www.financialexpress.com",
                "rss_url": "https://www.financialexpress.com/feed/",
                "category": NewsCategory.GENERAL,
                "priority": 8,
            },
            {
                "name": "reuters_india",
                "display_name": "Reuters India",
                "base_url": "https://www.reuters.com",
                "rss_url": "https://www.reuters.com/rssFeed/indiaNews",
                "category": NewsCategory.GLOBAL_MARKETS,
                "priority": 10,
            },
        ]

    async def fetch_all_news(self) -> List[Dict[str, Any]]:
        """Fetch news from all configured sources."""
        all_articles = []

        for source in self.sources:
            try:
                articles = await self._fetch_from_rss(source)
                all_articles.extend(articles)
            except Exception as e:
                logger.error("Failed to fetch from source", source=source["name"], error=str(e))

        return all_articles

    async def _fetch_from_rss(self, source: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Fetch articles from RSS feed."""
        rss_url = source.get("rss_url")
        if not rss_url:
            return []

        try:
            response = await self.http_client.get(rss_url)
            response.raise_for_status()
            feed = feedparser.parse(response.text)

            articles = []
            for entry in feed.entries[:settings.NEWS_MAX_ARTICLES_PER_FETCH]:
                article = {
                    "source_name": source["name"],
                    "external_id": entry.get("id", entry.get("link", "")),
                    "title": entry.get("title", ""),
                    "summary": entry.get("summary", ""),
                    "url": entry.get("link", ""),
                    "published_at": self._parse_date(entry.get("published", "")),
                    "author": entry.get("author", ""),
                    "category": source["category"],
                }
                articles.append(article)

            return articles
        except Exception as e:
            logger.error("RSS fetch error", source=source["name"], error=str(e))
            return []

    def _parse_date(self, date_str: str) -> datetime:
        """Parse date string to datetime."""
        try:
            import dateutil.parser
            return dateutil.parser.parse(date_str)
        except:
            return datetime.now(UTC)

    async def process_articles(
        self,
        articles: List[Dict[str, Any]],
        session,
    ) -> List[NewsArticle]:
        """Process and store articles with sentiment analysis."""
        saved_articles = []

        for article_data in articles:
            try:
                # Check for duplicates
                existing = await self._check_duplicate(article_data, session)
                if existing:
                    continue

                # Analyze sentiment
                sentiment, sentiment_score = await self._analyze_sentiment(article_data)
                impact, impact_score = await self._analyze_impact(article_data, sentiment_score)

                # Extract related symbols
                related_symbols = self._extract_symbols(article_data)

                # Create article
                article = NewsArticle(
                    source_id=None,  # Would link to NewsSource table
                    external_id=article_data["external_id"],
                    url=article_data["url"],
                    title=article_data["title"],
                    summary=article_data["summary"],
                    author=article_data["author"],
                    published_at=article_data["published_at"],
                    category=article_data["category"],
                    sentiment=sentiment,
                    sentiment_score=sentiment_score,
                    impact=impact,
                    impact_score=impact_score,
                    related_symbols=related_symbols,
                    primary_symbol=related_symbols[0] if related_symbols else None,
                    is_processed=True,
                )
                session.add(article)
                saved_articles.append(article)

            except Exception as e:
                logger.error("Failed to process article", error=str(e))

        await session.commit()
        return saved_articles

    async def _check_duplicate(self, article_data: Dict, session) -> Optional[NewsArticle]:
        """Check if article already exists."""
        from sqlalchemy import select

        # Check by URL hash
        url_hash = hashlib.md5(article_data["url"].encode()).hexdigest()
        result = await session.execute(
            select(NewsArticle).where(NewsArticle.url == article_data["url"])
        )
        return result.scalar_one_or_none()

    async def _analyze_sentiment(self, article: Dict[str, Any]) -> Tuple[NewsSentiment, Decimal]:
        """Analyze article sentiment using simple keyword-based approach."""
        text = f"{article['title']} {article['summary']}".lower()

        positive_keywords = [
            "gain", "rise", "surge", "jump", "rally", "boost", "growth", "profit",
            "beat", "exceed", "strong", "bullish", "positive", "up", "higher",
            "record", "high", "buy", "recommend", "upgrade", "outperform",
        ]

        negative_keywords = [
            "fall", "drop", "decline", "crash", "plunge", "loss", "weak", "bearish",
            "negative", "down", "lower", "sell", "downgrade", "underperform",
            "miss", "below", "concern", "risk", "warn", "cut",
        ]

        positive_count = sum(1 for kw in positive_keywords if kw in text)
        negative_count = sum(1 for kw in negative_keywords if kw in text)

        total = positive_count + negative_count
        if total == 0:
            return NewsSentiment.NEUTRAL, Decimal("0")

        score = (positive_count - negative_count) / total

        if score > 0.2:
            return NewsSentiment.POSITIVE, Decimal(str(score))
        elif score < -0.2:
            return NewsSentiment.NEGATIVE, Decimal(str(score))
        else:
            return NewsSentiment.NEUTRAL, Decimal(str(score))

    async def _analyze_impact(
        self,
        article: Dict[str, Any],
        sentiment_score: Decimal,
    ) -> Tuple[NewsImpact, Decimal]:
        """Analyze potential market impact."""
        text = f"{article['title']} {article['summary']}".lower()

        high_impact_keywords = [
            "rbi", "repo rate", "interest rate", "inflation", "gdp", "budget",
            "earnings", "results", "dividend", "bonus", "split", "merger",
            "acquisition", "buyback", "ipo", "fii", "dii", "crude oil",
            "rupee", "dollar", "fed", "federal reserve", "geopolitical",
        ]

        medium_impact_keywords = [
            "sector", "industry", "company", "stock", "share", "market",
            "nifty", "sensex", "bank nifty", "index", "trading",
        ]

        impact_score = 0.0
        for kw in high_impact_keywords:
            if kw in text:
                impact_score += 0.3
        for kw in medium_impact_keywords:
            if kw in text:
                impact_score += 0.1

        # Boost by sentiment strength
        impact_score += float(abs(sentiment_score)) * 0.5

        impact_score = min(1.0, impact_score)

        if impact_score >= 0.7:
            return NewsImpact.CRITICAL, Decimal(str(impact_score))
        elif impact_score >= 0.4:
            return NewsImpact.HIGH, Decimal(str(impact_score))
        elif impact_score >= 0.2:
            return NewsImpact.MEDIUM, Decimal(str(impact_score))
        else:
            return NewsImpact.LOW, Decimal(str(impact_score))

    def _extract_symbols(self, article: Dict[str, Any]) -> List[str]:
        """Extract stock symbols from article text."""
        text = f"{article['title']} {article['summary']}".upper()

        # Common Indian stock symbols (simplified)
        known_symbols = [
            "RELIANCE", "TCS", "INFOSYS", "HDFC", "ICICI", "SBI", "ITC",
            "HINDUNILVR", "BHARTIARTL", "KOTAKBANK", "LT", "AXISBANK",
            "MARUTI", "BAJFINANCE", "ASIANPAINT", "NESTLEIND", "ULTRACEMCO",
            "TITAN", "SUNPHARMA", "POWERGRID", "NTPC", "ONGC", "COALINDIA",
            "NIFTY", "BANKNIFTY", "SENSEX", "GIFTNIFTY",
        ]

        found = []
        for symbol in known_symbols:
            if symbol in text:
                found.append(symbol)

        return found

    async def update_sentiment_analysis(self, session) -> None:
        """Update aggregated sentiment analysis for all instruments."""
        from sqlalchemy import select, func
        from app.models.market import Instrument

        # Get all instruments with recent news
        result = await session.execute(
            select(Instrument.id).where(Instrument.is_active == True)
        )
        instrument_ids = result.scalars().all()

        for inst_id in instrument_ids:
            for interval in ["1h", "4h", "1d", "1w"]:
                await self._compute_sentiment_for_instrument(inst_id, interval, session)

    async def _compute_sentiment_for_instrument(
        self,
        instrument_id: str,
        interval: str,
        session,
    ) -> None:
        """Compute sentiment analysis for an instrument and interval."""
        from sqlalchemy import select

        # Determine period
        interval_map = {
            "1h": timedelta(hours=1),
            "4h": timedelta(hours=4),
            "1d": timedelta(days=1),
            "1w": timedelta(weeks=1),
        }
        delta = interval_map.get(interval, timedelta(days=1))
        period_end = datetime.now(UTC)
        period_start = period_end - delta

        # Get articles
        result = await session.execute(
            select(NewsArticle).where(
                NewsArticle.primary_symbol.is_not(None),
                NewsArticle.published_at >= period_start,
                NewsArticle.published_at <= period_end,
                NewsArticle.is_duplicate == False,
            )
        )
        articles = result.scalars().all()

        if not articles:
            return

        # Aggregate
        total = len(articles)
        positive = sum(1 for a in articles if a.sentiment == NewsSentiment.POSITIVE)
        negative = sum(1 for a in articles if a.sentiment == NewsSentiment.NEGATIVE)
        neutral = sum(1 for a in articles if a.sentiment == NewsSentiment.NEUTRAL)

        avg_sentiment = sum(float(a.sentiment_score or 0) for a in articles) / total
        high_impact = sum(1 for a in articles if a.impact in [NewsImpact.HIGH, NewsImpact.CRITICAL])
        avg_impact = sum(float(a.impact_score or 0) for a in articles) / total

        # Top categories
        cat_counts = {}
        for a in articles:
            cat_counts[a.category.value] = cat_counts.get(a.category.value, 0) + 1
        top_cats = sorted(cat_counts.items(), key=lambda x: x[1], reverse=True)[:5]

        # Save or update
        analysis = NewsSentimentAnalysis(
            instrument_id=instrument_id,
            period_start=period_start,
            period_end=period_end,
            interval=interval,
            total_articles=total,
            positive_count=positive,
            negative_count=negative,
            neutral_count=neutral,
            avg_sentiment_score=Decimal(str(avg_sentiment)),
            weighted_sentiment_score=Decimal(str(avg_sentiment)),
            high_impact_count=high_impact,
            avg_impact_score=Decimal(str(avg_impact)),
            top_categories=[{"category": c, "count": n} for c, n in top_cats],
        )
        session.add(analysis)

    async def close(self):
        """Close HTTP client."""
        await self.http_client.aclose()


# Global instance
news_service = NewsService()