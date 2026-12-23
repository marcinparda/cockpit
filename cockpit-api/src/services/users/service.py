"""User service for user management operations."""

from collections.abc import Sequence
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.services.authentication.passwords import hashing as password_hashing
from src.services.authentication.passwords import rules as password_rules
from src.services.authorization.permissions.enums import Actions, Features
from src.services.authorization.user_permissions.models import UserPermission
from src.services.users import repository
from src.services.users.models import User


async def get_user_by_id(db: AsyncSession, user_id: UUID) -> User:
    """Get user by user ID."""
    user = await repository.get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


async def get_user_by_email(db: AsyncSession, email: str) -> User | None:
    """
    Get user by email address.

    Args:
        db: Database session
        email: User's email address

    Returns:
        User object if found, None otherwise
    """
    return await repository.get_user_by_email(db, email)


async def _verify_current_password(user: User, current_password: str) -> None:
    """Verify user's current password."""
    if not password_hashing.verify_password(current_password, str(user.password_hash)):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")


async def _validate_and_hash_new_password(new_password: str) -> str:
    """Validate new password strength and return hash."""
    is_valid, errors = password_rules.validate_password_strength(new_password)
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=f"Password validation failed: {', '.join(errors)}"
        )
    return password_hashing.hash_password(new_password)


async def change_user_password(db: AsyncSession, user_id: UUID, current_password: str, new_password: str) -> bool:
    """
    Change user's password after validating current password.

    Args:
        db: Database session
        user_id: User's UUID
        current_password: Current password for verification
        new_password: New password to set

    Returns:
        True if password changed successfully

    Raises:
        HTTPException: If validation fails
    """
    user = await get_user_by_id(db, user_id)
    await _verify_current_password(user, current_password)
    new_password_hash = await _validate_and_hash_new_password(new_password)

    user.password_hash = new_password_hash
    user.password_changed = True
    await repository.update_user(db, user)

    return True


async def get_all_users(db: AsyncSession, skip: int = 0, limit: int = 100) -> Sequence[User]:
    """
    Get all users with role information (admin only).

    Args:
        db: Database session
        skip: Number of records to skip
        limit: Maximum number of records to return

    Returns:
        Sequence of User objects with roles loaded
    """
    return await repository.get_all_users(db, skip, limit)


async def _validate_email_not_exists(db: AsyncSession, email: str) -> None:
    """Validate that email is not already registered."""
    existing_user = await repository.get_user_by_email(db, email)
    if existing_user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered")


async def _validate_role_exists(db: AsyncSession, role_id: UUID) -> None:
    """Validate that role exists."""
    role = await repository.get_role_by_id(db, role_id)
    if not role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Role not found")


async def _prepare_user_password(temporary_password: str | None = None) -> str:
    """Prepare and validate user password."""
    if not temporary_password:
        temporary_password = password_rules.generate_temporary_password()

    is_valid, errors = password_rules.validate_password_strength(temporary_password)
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=f"Password validation failed: {', '.join(errors)}"
        )

    return password_hashing.hash_password(temporary_password)


async def _dashboard_permission_ids(db: AsyncSession) -> Sequence[UUID]:
    """IDs of the permissions a User needs to see their Dashboard and choose favorites."""
    actions = [Actions.READ, Actions.UPDATE]
    permission_ids = await repository.get_permission_ids(db, Features.DASHBOARD, actions)
    if len(permission_ids) != len(actions):
        raise RuntimeError("The dashboard read and update permissions are not seeded; run the migrations")
    return permission_ids


async def create_user(
    db: AsyncSession, email: str, role_id: UUID, created_by_id: UUID, temporary_password: str | None = None
) -> User:
    """Create a new user (admin only), with the permissions their own Dashboard needs."""
    await _validate_email_not_exists(db, email)
    await _validate_role_exists(db, role_id)
    password_hash = await _prepare_user_password(temporary_password)

    new_user = User(
        email=email,
        password_hash=password_hash,
        role_id=role_id,
        created_by=created_by_id,
        is_active=True,
        password_changed=False,
    )

    return await repository.save_user(db, new_user, await _dashboard_permission_ids(db))


async def _validate_email_update(db: AsyncSession, user: User, new_email: str) -> None:
    """Validate email update - ensure new email is not already taken."""
    if new_email != user.email:
        existing_user = await repository.get_user_by_email(db, new_email)
        if existing_user:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered")


async def _apply_user_updates(
    user: User, email: str | None = None, is_active: bool | None = None, role_id: UUID | None = None
) -> None:
    """Apply updates to user object."""
    if email is not None:
        user.email = email
    if is_active is not None:
        user.is_active = is_active
    if role_id is not None:
        user.role_id = role_id


async def update_user(
    db: AsyncSession,
    user_id: UUID,
    email: str | None = None,
    is_active: bool | None = None,
    role_id: UUID | None = None,
) -> User:
    """Update user information (admin only)."""
    user = await repository.get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if email:
        await _validate_email_update(db, user, email)

    if role_id:
        await _validate_role_exists(db, role_id)

    await _apply_user_updates(user, email, is_active, role_id)

    return await repository.update_user(db, user)


async def delete_user(db: AsyncSession, user_id: UUID) -> bool:
    """
    Delete user (admin only).

    Args:
        db: Database session
        user_id: User ID to delete

    Returns:
        True if user was deleted

    Raises:
        HTTPException: If user not found
    """
    # Get user
    user = await repository.get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    # Delete user (cascade will handle permissions)
    await repository.delete_user_record(db, user)

    return True


async def assign_role_to_user(db: AsyncSession, user_id: UUID, role_id: UUID) -> User:
    """
    Assign role to user (admin only).

    Args:
        db: Database session
        user_id: User ID
        role_id: Role ID to assign

    Returns:
        Updated User object with role relationship loaded

    Raises:
        HTTPException: If user or role not found
    """
    user = await update_user(db, user_id, role_id=role_id)
    await repository.refresh_user_with_role(db, user)
    return user


async def _validate_permissions_exist(db: AsyncSession, permission_ids: list[UUID]) -> None:
    """Validate that all permissions exist."""
    permissions = await repository.get_permissions_by_ids(db, permission_ids)
    if len(permissions) != len(permission_ids):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="One or more permissions not found")


async def _validate_permissions_not_assigned(db: AsyncSession, user_id: UUID, permission_ids: list[UUID]) -> None:
    """Validate that permissions are not already assigned to user."""
    existing_permissions = await repository.get_existing_user_permissions(db, user_id, permission_ids)
    if existing_permissions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="One or more permissions already assigned to user"
        )


async def _create_permission_assignments(user_id: UUID, permission_ids: list[UUID]) -> list[UserPermission]:
    """Create UserPermission objects for assignment."""
    return [UserPermission(user_id=user_id, permission_id=permission_id) for permission_id in permission_ids]


async def assign_permissions_to_user(
    db: AsyncSession, user_id: UUID, permission_ids: list[UUID]
) -> list[UserPermission]:
    """Assign permissions to user (admin only)."""
    await _validate_permissions_exist(db, permission_ids)
    await _validate_permissions_not_assigned(db, user_id, permission_ids)

    new_assignments = await _create_permission_assignments(user_id, permission_ids)
    return await repository.save_user_permissions(db, new_assignments)


async def revoke_user_permission(db: AsyncSession, user_id: UUID, permission_id: UUID) -> bool:
    """
    Revoke specific permission from user (admin only).

    Args:
        db: Database session
        user_id: User ID
        permission_id: Permission ID to revoke

    Returns:
        True if permission was revoked

    Raises:
        HTTPException: If permission assignment not found
    """
    # Delete the permission assignment
    deleted_count = await repository.delete_user_permission(db, user_id, permission_id)

    if deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Permission assignment not found")

    return True


async def onboard_new_user(
    db: AsyncSession, email: str, role_id: UUID, created_by_id: UUID, temporary_password: str | None = None
) -> User:
    new_user = await create_user(
        db=db, email=email, role_id=role_id, created_by_id=created_by_id, temporary_password=temporary_password
    )

    await repository.refresh_user_with_role(db, new_user)

    return new_user
