"""
API dependencies for authentication and authorization.
"""
from typing import Optional
from uuid import UUID
from fastapi import Depends, HTTPException, status, Request
from fastapi.security import OAuth2PasswordBearer, HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.config import settings
from app.core.database import get_async_session
from app.core.security import verify_token, decode_token
from app.core.exceptions import AuthenticationError, AuthorizationError
from app.models.user import User, UserRole


# OAuth2 scheme for token extraction
oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_PREFIX}/auth/login",
    auto_error=False,
)

# HTTP Bearer scheme for optional auth
bearer_scheme = HTTPBearer(auto_error=False)


async def get_current_user_id(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> Optional[str]:
    """Extract user ID from token without full user lookup."""
    if not credentials:
        return None

    token = credentials.credentials
    payload = decode_token(token)
    if not payload or payload.get("type") != "access":
        return None

    return payload.get("sub")


async def get_current_user(
    user_id: str = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_async_session),
) -> User:
    """Get current authenticated user."""
    if not user_id:
        raise AuthenticationError("Not authenticated")

    result = await session.execute(
        select(User).where(User.id == UUID(user_id))
    )
    user = result.scalar_one_or_none()

    if not user:
        raise AuthenticationError("User not found")

    return user


async def get_current_active_user(
    current_user: User = Depends(get_current_user),
) -> User:
    """Get current active user."""
    if not current_user.is_active:
        raise AuthenticationError("Inactive user")
    return current_user


async def get_current_verified_user(
    current_user: User = Depends(get_current_active_user),
) -> User:
    """Get current verified user."""
    if not current_user.is_verified:
        raise AuthenticationError("Email not verified")
    return current_user


async def get_optional_current_user(
    user_id: Optional[str] = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_async_session),
) -> Optional[User]:
    """Get current user if authenticated, otherwise None."""
    if not user_id:
        return None

    result = await session.execute(
        select(User).where(User.id == UUID(user_id))
    )
    return result.scalar_one_or_none()


def require_role(*allowed_roles: UserRole):
    """Dependency factory for role-based access control."""

    async def role_checker(
        current_user: User = Depends(get_current_active_user),
    ) -> User:
        if current_user.role not in allowed_roles:
            raise AuthorizationError(
                f"Required role: {', '.join(r.value for r in allowed_roles)}"
            )
        return current_user

    return role_checker


require_admin = require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)
require_premium = require_role(UserRole.PREMIUM, UserRole.ADMIN, UserRole.SUPER_ADMIN)


class RateLimiter:
    """Simple in-memory rate limiter (use Redis in production)."""

    def __init__(self):
        self.requests = {}

    def is_allowed(self, key: str, limit: int, window: int) -> bool:
        import time
        now = time.time()
        if key not in self.requests:
            self.requests[key] = []

        # Clean old requests
        self.requests[key] = [t for t in self.requests[key] if now - t < window]

        if len(self.requests[key]) >= limit:
            return False

        self.requests[key].append(now)
        return True


rate_limiter = RateLimiter()


async def rate_limit_dependency(
    request: Request,
    limit: int = 100,
    window: int = 60,
):
    """Rate limiting dependency."""
    client_ip = request.client.host if request.client else "unknown"
    key = f"rate_limit:{client_ip}:{request.url.path}"

    if not rate_limiter.is_allowed(key, limit, window):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded",
            headers={"Retry-After": str(window)},
        )