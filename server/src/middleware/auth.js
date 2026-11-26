import User from '../models/User.js';
import { verifyAccessToken } from '../utils/jwt.js';

export const authenticate = async (req, res, next) => {
  try {
    // Explicitly reject Bearer tokens to enforce the HTTP-only cookie authentication policy
    if (req.headers.authorization) {
      return res.status(401).json({
        success: false,
        message: 'Bearer authorization header is not accepted. HTTP-only cookie authentication is strictly enforced.',
      });
    }

    // Authenticate exclusively via secure HTTP-only access cookie
    const token = req.cookies?.accessToken;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. HTTP-only access cookie missing.',
      });
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          code: 'TOKEN_EXPIRED',
          message: 'Access token expired.',
        });
      }
      return res.status(401).json({
        success: false,
        code: 'TOKEN_INVALID',
        message: 'Invalid access token.',
      });
    }

    const user = await User.findById(decoded.userId);
    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'User no longer exists or is inactive.',
      });
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};
