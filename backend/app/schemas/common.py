"""
Common Pydantic schemas for API responses.
"""
from typing import Generic, TypeVar, Optional, List, Any
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict

T = TypeVar("T")


class PaginatedResponse(BaseModel, Generic[T]):
    """Paginated response wrapper."""

    model_config = ConfigDict(from_attributes=True)

    items: List[T] = Field(default_factory=list)
    total: int = 0
    page: int = 1
    page_size: int = 20
    total_pages: int = 0
    has_next: bool = False
    has_prev: bool = False


class ErrorResponse(BaseModel):
    """Error response schema."""

    model_config = ConfigDict(from_attributes=True)

    code: str
    message: str
    details: Optional[dict] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    path: Optional[str] = None


class SuccessResponse(BaseModel):
    """Success response schema."""

    model_config = ConfigDict(from_attributes=True)

    message: str
    data: Optional[Any] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)


class HealthCheckResponse(BaseModel):
    """Health check response."""

    model_config = ConfigDict(from_attributes=True)

    status: str  # healthy, degraded, unhealthy
    version: str
    environment: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    checks: dict = Field(default_factory=dict)


class MessageResponse(BaseModel):
    """Simple message response."""

    model_config = ConfigDict(from_attributes=True)

    message: str


class BulkOperationResponse(BaseModel):
    """Response for bulk operations."""

    model_config = ConfigDict(from_attributes=True)

    success_count: int = 0
    failure_count: int = 0
    errors: List[ErrorResponse] = Field(default_factory=list)