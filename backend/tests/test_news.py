import pytest
from httpx import AsyncClient
from unittest.mock import AsyncMock, patch


class TestNewsEndpoints:
    """Tests for news endpoints."""

    @pytest.mark.asyncio
    async def test_get_news(self, client: AsyncClient, auth_headers, db_session):
        """Test getting news articles."""
        from app.models.news import NewsArticle
        from app.models.user import User

        user = await db_session.get(User, 1)
        articles = [
            NewsArticle(
                title="Reliance Q3 Results",
                summary="Revenue up 15%",
                source="Economic Times",
                url="https://example.com/1",
                sentiment="positive",
                sentiment_score=0.8,
                symbols=["RELIANCE"],
                categories=["earnings"],
            ),
            NewsArticle(
                title="TCS Buyback",
                summary="Buyback announced",
                source="Business Standard",
                url="https://example.com/2",
                sentiment="neutral",
                sentiment_score=0.1,
                symbols=["TCS"],
                categories=["corporate_action"],
            ),
        ]
        db_session.add_all(articles)
        await db_session.commit()

        response = await client.get("/api/v1/news?limit=10", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert len(data) == 2
        assert data[0]["title"] == "Reliance Q3 Results"

    @pytest.mark.asyncio
    async def test_get_news_filter_sentiment(self, client: AsyncClient, auth_headers, db_session):
        """Test filtering news by sentiment."""
        from app.models.news import NewsArticle
        from app.models.user import User

        user = await db_session.get(User, 1)
        articles = [
            NewsArticle(title="Positive News", summary="...", source="Test", url="https://example.com/1", sentiment="positive", sentiment_score=0.8, symbols=["RELIANCE"]),
            NewsArticle(title="Negative News", summary="...", source="Test", url="https://example.com/2", sentiment="negative", sentiment_score=-0.7, symbols=["TCS"]),
        ]
        db_session.add_all(articles)
        await db_session.commit()

        response = await client.get("/api/v1/news?sentiment=positive", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert len(data) == 1
        assert data[0]["sentiment"] == "positive"

    @pytest.mark.asyncio
    async def test_get_news_filter_symbol(self, client: AsyncClient, auth_headers, db_session):
        """Test filtering news by symbol."""
        from app.models.news import NewsArticle
        from app.models.user import User

        user = await db_session.get(User, 1)
        articles = [
            NewsArticle(title="Reliance News", summary="...", source="Test", url="https://example.com/1", sentiment="positive", sentiment_score=0.8, symbols=["RELIANCE"]),
            NewsArticle(title="TCS News", summary="...", source="Test", url="https://example.com/2", sentiment="neutral", sentiment_score=0.1, symbols=["TCS"]),
        ]
        db_session.add_all(articles)
        await db_session.commit()

        response = await client.get("/api/v1/news?symbol=RELIANCE", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert len(data) == 1
        assert "RELIANCE" in data[0]["symbols"]

    @pytest.mark.asyncio
    async def test_get_news_detail(self, client: AsyncClient, auth_headers, db_session):
        """Test getting news article detail."""
        from app.models.news import NewsArticle
        from app.models.user import User

        user = await db_session.get(User, 1)
        article = NewsArticle(
            title="Test Article",
            summary="Summary",
            source="Test Source",
            url="https://example.com/test",
            content="Full article content here...",
            sentiment="positive",
            sentiment_score=0.8,
            symbols=["RELIANCE"],
            categories=["earnings"],
        )
        db_session.add(article)
        await db_session.commit()
        await db_session.refresh(article)

        response = await client.get(f"/api/v1/news/{article.id}", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["title"] == "Test Article"
        assert data["content"] == "Full article content here..."

    @pytest.mark.asyncio
    async def test_get_breaking_news(self, client: AsyncClient, auth_headers, db_session):
        """Test getting breaking news."""
        from app.models.news import NewsArticle
        from app.models.user import User

        user = await db_session.get(User, 1)
        articles = [
            NewsArticle(title="Breaking: Market Crash", summary="...", source="Test", url="https://example.com/1", sentiment="negative", sentiment_score=-0.9, is_breaking=True, symbols=["NIFTY"]),
            NewsArticle(title="Regular News", summary="...", source="Test", url="https://example.com/2", sentiment="neutral", sentiment_score=0.0, is_breaking=False, symbols=["RELIANCE"]),
        ]
        db_session.add_all(articles)
        await db_session.commit()

        response = await client.get("/api/v1/news/breaking", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert len(data) == 1
        assert data[0]["is_breaking"] is True

    @pytest.mark.asyncio
    async def test_get_news_sentiment_summary(self, client: AsyncClient, auth_headers, db_session):
        """Test getting news sentiment summary."""
        from app.models.news import NewsArticle
        from app.models.user import User

        user = await db_session.get(User, 1)
        articles = [
            NewsArticle(title="Positive 1", summary="...", source="Test", url="https://example.com/1", sentiment="positive", sentiment_score=0.8, symbols=["RELIANCE"]),
            NewsArticle(title="Positive 2", summary="...", source="Test", url="https://example.com/2", sentiment="positive", sentiment_score=0.6, symbols=["TCS"]),
            NewsArticle(title="Negative 1", summary="...", source="Test", url="https://example.com/3", sentiment="negative", sentiment_score=-0.7, symbols=["INFY"]),
        ]
        db_session.add_all(articles)
        await db_session.commit()

        response = await client.get("/api/v1/news/sentiment/summary", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert "positive_count" in data
        assert "negative_count" in data
        assert "neutral_count" in data
        assert "average_sentiment" in data


class TestNewsService:
    """Tests for news service."""

    @pytest.mark.asyncio
    async def test_sentiment_analysis(self):
        """Test sentiment analysis on text."""
        from app.services.news import NewsService

        service = NewsService()

        # Test positive sentiment
        positive_text = "Company reports record profits and strong growth outlook"
        sentiment, score = await service.analyze_sentiment(positive_text)
        assert sentiment == "positive"
        assert score > 0

        # Test negative sentiment
        negative_text = "Company warns of massive losses and bankruptcy risk"
        sentiment, score = await service.analyze_sentiment(negative_text)
        assert sentiment == "negative"
        assert score < 0

        # Test neutral sentiment
        neutral_text = "Company announces quarterly results meeting expectations"
        sentiment, score = await service.analyze_sentiment(neutral_text)
        assert sentiment in ["neutral", "positive", "negative"]
        assert -0.5 <= score <= 0.5

    @pytest.mark.asyncio
    async def test_extract_symbols(self):
        """Test extracting stock symbols from text."""
        from app.services.news import NewsService

        service = NewsService()

        text = "Reliance Industries (RELIANCE) and TCS (TCS) reported earnings"
        symbols = service.extract_symbols(text)
        assert "RELIANCE" in symbols
        assert "TCS" in symbols

    @pytest.mark.asyncio
    async def test_categorize_news(self):
        """Test news categorization."""
        from app.services.news import NewsService

        service = NewsService()

        # Earnings
        text = "Company reports quarterly earnings beat estimates"
        categories = service.categorize_news(text)
        assert "earnings" in categories

        # Corporate action
        text = "Company announces dividend and bonus shares"
        categories = service.categorize_news(text)
        assert "corporate_action" in categories

        # M&A
        text = "Company acquires competitor in merger deal"
        categories = service.categorize_news(text)
        assert "merger" in categories or "acquisition" in categories