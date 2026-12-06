"""
Authentication endpoints.
"""
import secrets
from datetime import datetime, UTC, timedelta
from fastapi import APIRouter, Depends, HTTPException, status, Request, Response
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from uuid import UUID

from app.core.config import settings
from app.core.database import get_async_session
from app.core.security import (
    verify_password,
    get_password_hash,
    create_access_token,
    create_refresh_token,
    verify_token,
    create_email_verification_token,
    create_password_reset_token,
    validate_password_strength,
)
import httpx
from app.core.exceptions import (
    AuthenticationError,
    ValidationError,
    ConflictError,
    RateLimitError,
)
from app.models.user import User, UserSession, EmailVerification, PasswordReset, UserRole
from app.schemas.user import (
    UserCreate,
    UserLogin,
    UserResponse,
    UserUpdate,
    Token,
    TokenRefresh,
    EmailVerificationRequest,
    EmailVerificationConfirm,
    PasswordResetRequest,
    PasswordResetConfirm,
    ChangePasswordRequest,
    UserSessionResponse,
    PushSubscriptionCreate,
    PushSubscriptionResponse,
)
from app.schemas.common import SuccessResponse, MessageResponse
from app.api.deps import get_current_user, get_current_active_user, get_optional_current_user

from pydantic import BaseModel

# OAuth schemas
class GoogleAuthRequest(BaseModel):
    code: str
    redirect_uri: str

class GitHubAuthRequest(BaseModel):
    code: str
    redirect_uri: str

router = APIRouter()


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(
    user_data: UserCreate,
    session: AsyncSession = Depends(get_async_session),
):
    """Register a new user."""
    # Check if email already exists
    existing_user = await session.execute(
        select(User).where(User.email == user_data.email)
    )
    if existing_user.scalar_one_or_none():
        raise ConflictError("Email already registered")

    # Validate password strength
    is_valid, error_msg = validate_password_strength(user_data.password)
    if not is_valid:
        raise ValidationError(error_msg)

    # Create user
    hashed_password = get_password_hash(user_data.password)
    user = User(
        email=user_data.email,
        hashed_password=hashed_password,
        full_name=user_data.full_name,
        phone_number=user_data.phone_number,
        role=UserRole.USER,
    )
    session.add(user)
    await session.flush()

    # Create email verification token
    verification_token = create_email_verification_token(user.email)
    # In production, send email here
    # await send_verification_email(user.email, verification_token)

    # For development, return token in response (remove in production)
    verification = EmailVerification(
        user_id=user.id,
        token_hash=get_password_hash(verification_token),  # Store hashed token
        email=user.email,
        expires_at=datetime.now(UTC) + timedelta(hours=settings.EMAIL_VERIFICATION_EXPIRE_HOURS),
    )
    session.add(verification)

    await session.commit()
    await session.refresh(user)

    return user


@router.post("/login", response_model=Token)
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    session: AsyncSession = Depends(get_async_session),
):
    """User login with username (email) and password."""
    # Find user by email
    result = await session.execute(
        select(User).where(User.email == form_data.username)
    )
    user = result.scalar_one_or_none()

    if not user or not verify_password(form_data.password, user.hashed_password):
        raise AuthenticationError("Incorrect email or password")

    if not user.is_active:
        raise AuthenticationError("Account is deactivated")

    # Update last login
    user.last_login_at = datetime.now(UTC)
    await session.commit()

    # Create tokens
    access_token = create_access_token(subject=str(user.id))
    refresh_token = create_refresh_token(subject=str(user.id))

    # Store refresh token session
    user_session = UserSession(
        user_id=user.id,
        refresh_token_hash=get_password_hash(refresh_token),
        expires_at=datetime.now(UTC) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )
    session.add(user_session)
    await session.commit()

    return Token(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@router.post("/refresh", response_model=Token)
async def refresh_token(
    token_data: TokenRefresh,
    session: AsyncSession = Depends(get_async_session),
):
    """Refresh access token using refresh token."""
    user_id = verify_token(token_data.refresh_token, "refresh")
    if not user_id:
        raise AuthenticationError("Invalid or expired refresh token")

    # Verify session exists and is not revoked
    result = await session.execute(
        select(UserSession).where(
            UserSession.user_id == UUID(user_id),
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > datetime.now(UTC),
        )
    )
    user_session = result.scalar_one_or_none()

    if not user_session or not verify_password(token_data.refresh_token, user_session.refresh_token_hash):
        raise AuthenticationError("Invalid refresh token")

    # Update session last used
    user_session.last_used_at = datetime.now(UTC)

    # Create new tokens
    access_token = create_access_token(subject=user_id)
    new_refresh_token = create_refresh_token(subject=user_id)

    # Rotate refresh token
    user_session.refresh_token_hash = get_password_hash(new_refresh_token)
    await session.commit()

    return Token(
        access_token=access_token,
        refresh_token=new_refresh_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@router.post("/logout", response_model=MessageResponse)
async def logout(
    token_data: TokenRefresh,
    session: AsyncSession = Depends(get_async_session),
):
    """Logout by revoking refresh token."""
    user_id = verify_token(token_data.refresh_token, "refresh")
    if user_id:
        result = await session.execute(
            select(UserSession).where(
                UserSession.user_id == UUID(user_id),
                UserSession.refresh_token_hash == get_password_hash(token_data.refresh_token),
            )
        )
        user_session = result.scalar_one_or_none()
        if user_session:
            user_session.revoked_at = datetime.now(UTC)
            await session.commit()

    return MessageResponse(message="Successfully logged out")


@router.post("/logout-all", response_model=MessageResponse)
async def logout_all(
    current_user: User = Depends(get_current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    """Logout from all devices by revoking all refresh tokens."""
    result = await session.execute(
        select(UserSession).where(
            UserSession.user_id == current_user.id,
            UserSession.revoked_at.is_(None),
        )
    )
    sessions = result.scalars().all()
    for sess in sessions:
        sess.revoked_at = datetime.now(UTC)
    await session.commit()

    return MessageResponse(message="Logged out from all devices")


@router.get("/me", response_model=UserResponse)
async def get_current_user_info(
    current_user: User = Depends(get_current_active_user),
):
    """Get current user profile."""
    return current_user


@router.patch("/me", response_model=UserResponse)
async def update_current_user(
    user_update: UserUpdate,
    current_user: User = Depends(get_current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    """Update current user profile."""
    update_data = user_update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(current_user, field, value)

    current_user.updated_at = datetime.now(UTC)
    await session.commit()
    await session.refresh(current_user)

    return current_user


@router.post("/change-password", response_model=MessageResponse)
async def change_password(
    password_data: ChangePasswordRequest,
    current_user: User = Depends(get_current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    """Change password for authenticated user."""
    if not verify_password(password_data.current_password, current_user.hashed_password):
        raise AuthenticationError("Current password is incorrect")

    is_valid, error_msg = validate_password_strength(password_data.new_password)
    if not is_valid:
        raise ValidationError(error_msg)

    current_user.hashed_password = get_password_hash(password_data.new_password)
    current_user.updated_at = datetime.now(UTC)
    await session.commit()

    # Revoke all other sessions for security
    result = await session.execute(
        select(UserSession).where(
            UserSession.user_id == current_user.id,
            UserSession.revoked_at.is_(None),
        )
    )
    sessions = result.scalars().all()
    for sess in sessions:
        sess.revoked_at = datetime.now(UTC)
    await session.commit()

    return MessageResponse(message="Password changed successfully. Please log in again.")


@router.post("/verify-email/request", response_model=MessageResponse)
async def request_email_verification(
    request: EmailVerificationRequest,
    session: AsyncSession = Depends(get_async_session),
):
    """Request email verification (resend)."""
    result = await session.execute(
        select(User).where(User.email == request.email)
    )
    user = result.scalar_one_or_none()

    if not user:
        # Don't reveal if email exists
        return MessageResponse(message="If the email exists, a verification link has been sent")

    if user.is_verified:
        return MessageResponse(message="Email is already verified")

    # Create new verification token
    verification_token = create_email_verification_token(user.email)
    verification = EmailVerification(
        user_id=user.id,
        token_hash=get_password_hash(verification_token),
        email=user.email,
        expires_at=datetime.now(UTC) + timedelta(hours=settings.EMAIL_VERIFICATION_EXPIRE_HOURS),
    )
    session.add(verification)
    await session.commit()

    # In production, send email here
    # await send_verification_email(user.email, verification_token)

    return MessageResponse(message="Verification email sent")


@router.post("/verify-email/confirm", response_model=MessageResponse)
async def confirm_email_verification(
    confirm: EmailVerificationConfirm,
    session: AsyncSession = Depends(get_async_session),
):
    """Confirm email verification with token."""
    # Find verification record (we need to check all unexpired tokens for this email)
    result = await session.execute(
        select(EmailVerification).where(
            EmailVerification.email == verify_token(confirm.token, "access"),
            EmailVerification.used_at.is_(None),
            EmailVerification.expires_at > datetime.now(UTC),
        )
    )
    # This is a simplified approach - in production, you'd store token hash and look it up
    # For now, we'll verify the token and find the user
    email = verify_token(confirm.token, "access")
    if not email:
        raise AuthenticationError("Invalid or expired verification token")

    result = await session.execute(
        select(EmailVerification).where(
            EmailVerification.email == email,
            EmailVerification.used_at.is_(None),
            EmailVerification.expires_at > datetime.now(UTC),
        )
    )
    verification = result.scalar_one_or_none()

    if not verification or not verify_password(confirm.token, verification.token_hash):
        raise AuthenticationError("Invalid or expired verification token")

    # Mark verification as used
    verification.used_at = datetime.now(UTC)

    # Update user
    user_result = await session.execute(
        select(User).where(User.email == email)
    )
    user = user_result.scalar_one_or_none()
    if user:
        user.is_verified = True
        user.email_verified_at = datetime.now(UTC)

    await session.commit()

    return MessageResponse(message="Email verified successfully")


@router.post("/forgot-password", response_model=MessageResponse)
async def forgot_password(
    request: PasswordResetRequest,
    session: AsyncSession = Depends(get_async_session),
):
    """Request password reset."""
    result = await session.execute(
        select(User).where(User.email == request.email)
    )
    user = result.scalar_one_or_none()

    if not user:
        # Don't reveal if email exists
        return MessageResponse(message="If the email exists, a password reset link has been sent")

    # Create reset token
    reset_token = create_password_reset_token(user.email)
    reset = PasswordReset(
        user_id=user.id,
        token_hash=get_password_hash(reset_token),
        expires_at=datetime.now(UTC) + timedelta(hours=1),
    )
    session.add(reset)
    await session.commit()

    # In production, send email here
    # await send_password_reset_email(user.email, reset_token)

    return MessageResponse(message="Password reset email sent")


@router.post("/reset-password", response_model=MessageResponse)
async def reset_password(
    confirm: PasswordResetConfirm,
    session: AsyncSession = Depends(get_async_session),
):
    """Reset password with token."""
    email = verify_token(confirm.token, "access")
    if not email:
        raise AuthenticationError("Invalid or expired reset token")

    is_valid, error_msg = validate_password_strength(confirm.password)
    if not is_valid:
        raise ValidationError(error_msg)

    result = await session.execute(
        select(PasswordReset).where(
            PasswordReset.user_id == (await session.execute(select(User.id).where(User.email == email))).scalar(),
            PasswordReset.used_at.is_(None),
            PasswordReset.expires_at > datetime.now(UTC),
        )
    )
    reset = result.scalar_one_or_none()

    if not reset or not verify_password(confirm.token, reset.token_hash):
        raise AuthenticationError("Invalid or expired reset token")

    # Update password
    user_result = await session.execute(select(User).where(User.email == email))
    user = user_result.scalar_one_or_none()
    if user:
        user.hashed_password = get_password_hash(confirm.password)
        user.updated_at = datetime.now(UTC)

    reset.used_at = datetime.now(UTC)

    # Revoke all sessions
    session_result = await session.execute(
        select(UserSession).where(UserSession.user_id == user.id)
    )
    for sess in session_result.scalars().all():
        sess.revoked_at = datetime.now(UTC)

    await session.commit()

    return MessageResponse(message="Password reset successfully. Please log in.")


@router.get("/sessions", response_model=list[UserSessionResponse])
async def get_user_sessions(
    current_user: User = Depends(get_current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    """Get active user sessions."""
    result = await session.execute(
        select(UserSession).where(
            UserSession.user_id == current_user.id,
            UserSession.revoked_at.is_(None),
        ).order_by(UserSession.last_used_at.desc())
    )
    sessions = result.scalars().all()

    # Get current session token from request (simplified)
    current_session_id = None  # Would need to extract from request

    return [
        UserSessionResponse(
            id=sess.id,
            user_agent=sess.user_agent,
            ip_address=sess.ip_address,
            device_info=sess.device_info,
            expires_at=sess.expires_at,
            created_at=sess.created_at,
            last_used_at=sess.last_used_at,
            is_current=sess.id == current_session_id,
        )
        for sess in sessions
    ]


@router.delete("/sessions/{session_id}", response_model=MessageResponse)
async def revoke_session(
    session_id: UUID,
    current_user: User = Depends(get_current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    """Revoke a specific session."""
    result = await session.execute(
        select(UserSession).where(
            UserSession.id == session_id,
            UserSession.user_id == current_user.id,
        )
    )
    user_session = result.scalar_one_or_none()

    if not user_session:
        raise HTTPException(status_code=404, detail="Session not found")

    user_session.revoked_at = datetime.now(UTC)
    await session.commit()

    return MessageResponse(message="Session revoked")


# Push notification subscriptions
@router.post("/push/subscribe", response_model=PushSubscriptionResponse)
async def subscribe_push(
    subscription: PushSubscriptionCreate,
    current_user: User = Depends(get_current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    """Subscribe to push notifications."""
    from app.models.user import PushSubscription

    # Check if already subscribed
    result = await session.execute(
        select(PushSubscription).where(
            PushSubscription.user_id == current_user.id,
            PushSubscription.endpoint == subscription.endpoint,
        )
    )
    existing = result.scalar_one_or_none()

    if existing:
        existing.last_used_at = datetime.now(UTC)
        existing.user_agent = subscription.user_agent
        await session.commit()
        await session.refresh(existing)
        return existing

    push_sub = PushSubscription(
        user_id=current_user.id,
        endpoint=subscription.endpoint,
        p256dh_key=subscription.p256dh_key,
        auth_key=subscription.auth_key,
        user_agent=subscription.user_agent,
    )
    session.add(push_sub)
    await session.commit()
    await session.refresh(push_sub)

    return push_sub


@router.delete("/push/unsubscribe", response_model=MessageResponse)
async def unsubscribe_push(
    endpoint: str,
    current_user: User = Depends(get_current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    """Unsubscribe from push notifications."""
    from app.models.user import PushSubscription

    result = await session.execute(
        select(PushSubscription).where(
            PushSubscription.user_id == current_user.id,
            PushSubscription.endpoint == endpoint,
        )
    )
    push_sub = result.scalar_one_or_none()

    if push_sub:
        await session.delete(push_sub)
        await session.commit()

    return MessageResponse(message="Push subscription removed")


@router.get("/push/subscriptions", response_model=list[PushSubscriptionResponse])
async def get_push_subscriptions(
    current_user: User = Depends(get_current_active_user),
    session: AsyncSession = Depends(get_async_session),
):
    """Get user's push subscriptions."""
    from app.models.user import PushSubscription

    result = await session.execute(
        select(PushSubscription).where(
            PushSubscription.user_id == current_user.id,
        ).order_by(PushSubscription.created_at.desc())
    )
    return result.scalars().all()


# =============================================================================
# OAuth Endpoints
# =============================================================================

@router.get("/google")
async def google_oauth():
    """Initiate Google OAuth flow."""
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=501, detail="Google OAuth not configured")

    google_auth_url = (
        "https://accounts.google.com/o/oauth2/v2/auth"
        f"?client_id={settings.GOOGLE_CLIENT_ID}"
        f"&redirect_uri={settings.GOOGLE_REDIRECT_URL}"
        "&response_type=code"
        "&scope=openid%20email%20profile"
        "&access_type=offline"
        "&prompt=consent"
    )
    return {"auth_url": google_auth_url}


@router.post("/google/callback", response_model=Token)
async def google_oauth_callback(
    auth_data: GoogleAuthRequest,
    session: AsyncSession = Depends(get_async_session),
):
    """Handle Google OAuth callback."""
    if not settings.GOOGLE_CLIENT_ID or not settings.GOOGLE_CLIENT_SECRET:
        raise HTTPException(status_code=501, detail="Google OAuth not configured")

    # Exchange code for tokens
    async with httpx.AsyncClient() as client:
        token_response = await client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "code": auth_data.code,
                "client_id": settings.GOOGLE_CLIENT_ID,
                "client_secret": settings.GOOGLE_CLIENT_SECRET,
                "redirect_uri": auth_data.redirect_uri,
                "grant_type": "authorization_code",
            },
        )

    if token_response.status_code != 200:
        raise AuthenticationError("Failed to exchange code for token")

    token_data = token_response.json()
    access_token = token_data.get("access_token")

    # Get user info from Google
    async with httpx.AsyncClient() as client:
        user_response = await client.get(
            "https://www.googleapis.com/oauth2/v2/userinfo",
            headers={"Authorization": f"Bearer {access_token}"},
        )

    if user_response.status_code != 200:
        raise AuthenticationError("Failed to get user info from Google")

    google_user = user_response.json()
    email = google_user.get("email")
    full_name = google_user.get("name", "")
    google_id = google_user.get("id")

    if not email:
        raise AuthenticationError("Email not provided by Google")

    # Find or create user
    result = await session.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()

    if not user:
        # Create new user
        user = User(
            email=email,
            hashed_password=get_password_hash(secrets.token_urlsafe(32)),  # Random password
            full_name=full_name,
            is_verified=True,  # Email verified by Google
            role=UserRole.USER,
        )
        session.add(user)
        await session.flush()

    # Update last login
    user.last_login_at = datetime.now(UTC)
    await session.commit()

    # Create tokens
    jwt_access_token = create_access_token(subject=str(user.id))
    refresh_token = create_refresh_token(subject=str(user.id))

    # Store refresh token session
    user_session = UserSession(
        user_id=user.id,
        refresh_token_hash=get_password_hash(refresh_token),
        expires_at=datetime.now(UTC) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )
    session.add(user_session)
    await session.commit()

    return Token(
        access_token=jwt_access_token,
        refresh_token=refresh_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@router.get("/github")
async def github_oauth():
    """Initiate GitHub OAuth flow."""
    if not settings.GITHUB_CLIENT_ID:
        raise HTTPException(status_code=501, detail="GitHub OAuth not configured")

    github_auth_url = (
        "https://github.com/login/oauth/authorize"
        f"?client_id={settings.GITHUB_CLIENT_ID}"
        f"&redirect_uri={settings.GITHUB_REDIRECT_URL}"
        "&scope=user:email"
        "&allow_signup=true"
    )
    return {"auth_url": github_auth_url}


@router.post("/github/callback", response_model=Token)
async def github_oauth_callback(
    auth_data: GitHubAuthRequest,
    session: AsyncSession = Depends(get_async_session),
):
    """Handle GitHub OAuth callback."""
    if not settings.GITHUB_CLIENT_ID or not settings.GITHUB_CLIENT_SECRET:
        raise HTTPException(status_code=501, detail="GitHub OAuth not configured")

    # Exchange code for access token
    async with httpx.AsyncClient() as client:
        token_response = await client.post(
            "https://github.com/login/oauth/access_token",
            data={
                "code": auth_data.code,
                "client_id": settings.GITHUB_CLIENT_ID,
                "client_secret": settings.GITHUB_CLIENT_SECRET,
                "redirect_uri": auth_data.redirect_uri,
            },
            headers={"Accept": "application/json"},
        )

    if token_response.status_code != 200:
        raise AuthenticationError("Failed to exchange code for token")

    token_data = token_response.json()
    access_token = token_data.get("access_token")

    if not access_token:
        raise AuthenticationError("No access token received from GitHub")

    # Get user info from GitHub
    async with httpx.AsyncClient() as client:
        user_response = await client.get(
            "https://api.github.com/user",
            headers={"Authorization": f"Bearer {access_token}"},
        )

        email_response = await client.get(
            "https://api.github.com/user/emails",
            headers={"Authorization": f"Bearer {access_token}"},
        )

    if user_response.status_code != 200:
        raise AuthenticationError("Failed to get user info from GitHub")

    github_user = user_response.json()
    email = github_user.get("email")

    # If email is not public, get it from emails endpoint
    if not email and email_response.status_code == 200:
        emails = email_response.json()
        primary_email = next((e for e in emails if e.get("primary")), None)
        if primary_email:
            email = primary_email.get("email")

    full_name = github_user.get("name") or github_user.get("login", "")
    github_id = github_user.get("id")

    if not email:
        raise AuthenticationError("Email not provided by GitHub")

    # Find or create user
    result = await session.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()

    if not user:
        # Create new user
        user = User(
            email=email,
            hashed_password=get_password_hash(secrets.token_urlsafe(32)),  # Random password
            full_name=full_name,
            is_verified=True,  # Email verified by GitHub
            role=UserRole.USER,
        )
        session.add(user)
        await session.flush()

    # Update last login
    user.last_login_at = datetime.now(UTC)
    await session.commit()

    # Create tokens
    jwt_access_token = create_access_token(subject=str(user.id))
    refresh_token = create_refresh_token(subject=str(user.id))

    # Store refresh token session
    user_session = UserSession(
        user_id=user.id,
        refresh_token_hash=get_password_hash(refresh_token),
        expires_at=datetime.now(UTC) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )
    session.add(user_session)
    await session.commit()

    return Token(
        access_token=jwt_access_token,
        refresh_token=refresh_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )