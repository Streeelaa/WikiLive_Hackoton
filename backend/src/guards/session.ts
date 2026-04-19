/**
 * guards/session.ts — Express middleware that extracts user identity from
 * the Authorization header.
 *
 * Hackathon shortcut: the Bearer token is treated as a raw userId.
 * A production build would verify a JWT here.
 */

import type { Request, Response, NextFunction } from 'express';

export interface SessionUser {
  id: string;
  name: string;
}

/* Extend Express Request so `req.user` is available downstream. */
declare global {
  namespace Express {
    interface Request {
      user: SessionUser;
    }
  }
}

const GUEST_USER: SessionUser = {
  id: '00000000-0000-0000-0000-000000000000',
  name: 'anonymous',
};

/**
 * Populates `req.user` from the `Authorization: Bearer <userId>` header,
 * falling back to a default guest identity so nothing blocks development.
 */
export function sessionGuard(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();

    req.user = {
      id: token,
      name: `user-${token.slice(0, 8)}`,
    };
  } else {
    req.user = { ...GUEST_USER };
  }

  next();
}
