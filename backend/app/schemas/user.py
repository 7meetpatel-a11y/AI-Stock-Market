"""
User-related Pydantic schemas.
"""
from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field, EmailStr, ConfigDict, field_validator
from uuid import UUID


class UserBase(BaseModel):
    """Base user schema."""

    model_config = ConfigDict(from_attributes=True)

    email: EmailStr
    full_name: str = Field(..., min_length=1, max_length=255)
    phone_number: Optional[str] = Field(None, pattern=r"^\+?[\d\s\-\(\)]{7,20}$")


class UserCreate(UserBase):
    """User registration schema."""

    password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("confirm_password")
    @classmethod
    def passwords_match(cls, v: str, info) -> str:
        if info.data.get("password") != v:
            raise ValueError("Passwords do not match")
        return v


class UserUpdate(BaseModel):
    """User update schema."""

    model_config = ConfigDict(from_attributes=True)

    full_name: Optional[str] = Field(None, min_length=1, max_length=255)
    phone_number: Optional[str] = Field(None, pattern=r"^\+?[1-9]\d{1,14}$")
    avatar_url: Optional[str] = Field(None, max_length=500)
    timezone: Optional[str] = Field(None, max_length=50)
    language: Optional[str] = Field(None, max_length=10)
    theme: Optional[str] = Field(None, pattern="^(light|dark|system)$")
    default_chart_interval: Optional[str] = Field(None, pattern="^(1m|3m|5m|15m|30m|1h|1d|1w)$")
    default_prediction_horizon: Optional[str] = Field(None, pattern="^(5m|15m|30m|1h|intraday|next_session)$")


class UserResponse(UserBase):
    """User response schema."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    role: str
    is_active: bool
    is_verified: bool
    is_superuser: bool
    avatar_url: Optional[str] = None
    timezone: str
    language: str
    theme: str
    default_chart_interval: str
    default_prediction_horizon: str
    created_at: datetime
    updated_at: datetime
    last_login_at: Optional[datetime] = None
    email_verified_at: Optional[datetime] = None


class UserLogin(BaseModel):
    """User login schema."""

    email: EmailStr
    password: str = Field(..., min_length=1)
    remember_me: bool = False


class Token(BaseModel):
    """Token response schema."""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int  # seconds


class TokenRefresh(BaseModel):
    """Token refresh schema."""

    refresh_token: str


class EmailVerificationRequest(BaseModel):
    """Email verification request."""

    email: EmailStr


class EmailVerificationConfirm(BaseModel):
    """Email verification confirmation."""

    token: str


class PasswordResetRequest(BaseModel):
    """Password reset request."""

    email: EmailStr


class PasswordResetConfirm(BaseModel):
    """Password reset confirmation."""

    token: str
    password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("confirm_password")
    @classmethod
    def passwords_match(cls, v: str, info) -> str:
        if info.data.get("password") != v:
            raise ValueError("Passwords do not match")
        return v


class ChangePasswordRequest(BaseModel):
    """Change password request (authenticated user)."""

    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("confirm_password")
    @classmethod
    def passwords_match(cls, v: str, info) -> str:
        if info.data.get("new_password") != v:
            raise ValueError("Passwords do not match")
        return v


class UserSessionResponse(BaseModel):
    """User session response."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_agent: Optional[str] = None
    ip_address: Optional[str] = None
    device_info: Optional[str] = None
    expires_at: datetime
    created_at: datetime
    last_used_at: datetime
    is_current: bool = False


class PushSubscriptionCreate(BaseModel):
    """Push subscription creation."""

    endpoint: str
    p256dh_key: str
    auth_key: str
    user_agent: Optional[str] = None


class PushSubscriptionResponse(BaseModel):
    """Push subscription response."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    endpoint: str
    created_at: datetime
    last_used_at: Optional[datetime] = None