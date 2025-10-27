export enum UserRole {
  ADMIN = 'admin',
  USER = 'user',
  VENDOR = 'vendor',
}

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 100;

// JWT Configuration
export const jwtConstants = {
  secret: process.env.JWT_SECRET || 'fallback-secret-key',
  expiresIn: process.env.JWT_EXPIRES_IN || '1d',
};

// Role-based permissions
export const RolePermissions = {
  [UserRole.ADMIN]: [
    'users:read',
    'users:write',
    'users:delete',
    'products:read',
    'products:write',
    'products:delete',
    'orders:read',
    'orders:write',
    'orders:delete',
    'payments:read',
    'payments:write',
  ],
  [UserRole.VENDOR]: [
    'products:read',
    'products:write',
    'orders:read',
    'orders:write',
  ],
  [UserRole.USER]: [
    'products:read',
    'orders:read',
    'orders:write',
    'payments:write',
  ],
};