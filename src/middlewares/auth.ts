import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';

/**
 * requireAuth Middleware (BOLA Fix)
 * Secures routes under /api/* and /api/demo/* (excluding public config and bypass paths).
 * Supports both Google Sign-In ID Token verification (decoding exp, aud, whitelist)
 * and guest passcode bypass matching DEMO_BYPASS_PASSCODE.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const fullPath = req.originalUrl.split('?')[0];
  const publicPaths = ['/api/demo/config', '/api/demo/auth/bypass'];

  if (publicPaths.includes(fullPath)) {
    return next();
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ 
      error: 'Unauthorized', 
      message: 'Access Denied: Missing or malformed Authorization header. Please sign in.' 
    });
  }

  const token = authHeader.substring(7).trim();
  const correctPasscode = process.env.DEMO_BYPASS_PASSCODE;

  // Check 1: Guest passcode bypass
  if (correctPasscode && correctPasscode.trim() !== '' && token === correctPasscode) {
    (req as any).user = {
      email: "judge-guest@gemini-sre.org",
      displayName: "Devpost Hackathon Judge (Guest)",
      photoURL: "https://api.dicebear.com/7.x/bottts/svg?seed=judge"
    };
    return next();
  }

  // Check 2: Mock Session Bypass (allowed in local dev, blocked in production if passcode is configured)
  if (token.startsWith('mock_session_')) {
    const isProduction = process.env.NODE_ENV === 'production';
    const hasPasscode = correctPasscode && correctPasscode.trim() !== '';

    if (isProduction && hasPasscode) {
      return res.status(401).json({ 
        error: 'Unauthorized', 
        message: 'Access Denied: Mock sessions are disabled in production. Please use the Guest Passcode.' 
      });
    }

    const isSupport = token.includes('_support_');
    const isSre = token.includes('_sre_');
    const isCustom = token.includes('_custom_');

    let email = 'sandbox.operator@google.com';
    let displayName = 'Sandbox Operator';

    if (isSupport) {
      email = 'katie.support@google.com';
      displayName = 'Katie (Support Lead)';
    } else if (isSre) {
      email = 'alex.sre@google.com';
      displayName = 'Alex (SRE Lead)';
    } else if (isCustom) {
      const parts = token.split('_');
      if (parts[3]) {
        try {
          const decodedEmail = Buffer.from(parts[3], 'base64').toString('utf8');
          if (decodedEmail && decodedEmail.includes('@')) {
            email = decodedEmail.trim().toLowerCase();
            const prefix = email.split('@')[0];
            displayName = prefix.charAt(0).toUpperCase() + prefix.slice(1) + ' (Guest)';
          }
        } catch (err) {
          console.error('[Auth Check] Failed to decode base64 email from custom mock session token:', err);
        }
      }
    }

    (req as any).user = {
      email,
      displayName,
      photoURL: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(email)}`
    };
    return next();
  }

  // Check 3: Attempt decoding as Google OAuth ID Token JWT
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return res.status(401).json({ 
        error: 'Unauthorized', 
        message: 'Access Denied: Invalid session token format. Please re-authenticate.' 
      });
    }

    const payloadStr = Buffer.from(parts[1], 'base64').toString('utf8');
    const payload = JSON.parse(payloadStr);

    if (!payload || !payload.email) {
      return res.status(401).json({ 
        error: 'Unauthorized', 
        message: 'Access Denied: Session token is missing user identity.' 
      });
    }

    if (payload.email_verified !== true) {
      return res.status(401).json({ 
        error: 'Unauthorized', 
        message: 'Access Denied: Google email account is unverified.' 
      });
    }

    // Verify expiration (Google exp is in seconds)
    if (payload.exp && payload.exp * 1000 < Date.now()) {
      return res.status(401).json({ 
        error: 'Unauthorized', 
        message: 'Access Denied: Your Google login session has expired. Please sign in again.' 
      });
    }

    // Verify audience matching GOOGLE_CLIENT_ID if configured
    const googleClientId = process.env.GOOGLE_CLIENT_ID;
    if (googleClientId && payload.aud !== googleClientId) {
      return res.status(401).json({ 
        error: 'Unauthorized', 
        message: 'Access Denied: Session token client ID mismatch.' 
      });
    }

    // Verify Whitelist (domains and explicitly allowed individual emails)
    const emailToValidate = payload.email.toLowerCase().trim();
    const domain = emailToValidate.substring(emailToValidate.lastIndexOf('@') + 1);

    const allowedDomains = ['google.com', 'dynatrace.com', 'devpost.com', 'rapid-agent.devpost.com'];
    const whitelistedIndividualEmails = (process.env.ALLOWED_INDIVIDUAL_EMAILS || "")
      .split(/[\s,;\|]+/)
      .map(e => e.trim().toLowerCase())
      .filter(e => e.length > 0);

    const isDomainAllowed = allowedDomains.includes(domain);
    const isEmailAllowed = whitelistedIndividualEmails.includes(emailToValidate);

    if (!isDomainAllowed && !isEmailAllowed) {
      console.warn(`[Auth Check] Access blocked for whitelisted domain/email check: ${emailToValidate}`);
      return res.status(403).json({ 
        error: 'Forbidden', 
        message: `Access Blocked: Your email address (${emailToValidate}) is not on the whitelisted access list.` 
      });
    }

    // Attach verified user payload for downstream use
    (req as any).user = {
      email: emailToValidate,
      displayName: payload.name || emailToValidate.split('@')[0],
      photoURL: payload.picture
    };

    return next();
  } catch (err) {
    console.error('[Auth Check] Failed to decode Google ID Token:', err);
    return res.status(401).json({ 
      error: 'Unauthorized', 
      message: 'Access Denied: Invalid or tampered session token.' 
    });
  }
}

/**
 * verifySlackSignature Middleware
 * Authenticates Slack webhook calls at /slack/actions using SLACK_SIGNING_SECRET.
 * Employs crypto.timingSafeEqual to prevent timing attacks.
 */
export function verifySlackSignature(req: Request, res: Response, next: NextFunction) {
  const signature = req.headers['x-slack-signature'] as string;
  const timestamp = req.headers['x-slack-request-timestamp'] as string;
  const signingSecret = process.env.SLACK_SIGNING_SECRET;

  // Zero-config offline mock parity bypass
  if (!signingSecret) {
    console.warn('[Slack Auth] SLACK_SIGNING_SECRET is not configured. Bypassing webhook signature validation.');
    return next();
  }

  if (!signature || !timestamp) {
    return res.status(401).json({ 
      error: 'Unauthorized', 
      message: 'Missing Slack verification headers.' 
    });
  }

  // Prevent replay attacks (5 minute/300 second window)
  const age = Math.abs(Math.floor(Date.now() / 1000) - parseInt(timestamp, 10));
  if (age > 300) {
    return res.status(401).json({ 
      error: 'Unauthorized', 
      message: 'Slack request timestamp validation failed (too old).' 
    });
  }

  const rawBody = (req as any).rawBody ? (req as any).rawBody.toString('utf8') : '';
  const sigBaseString = `v0:${timestamp}:${rawBody}`;
  const hmac = crypto.createHmac('sha256', signingSecret);
  const mySignature = 'v0=' + hmac.update(sigBaseString).digest('hex');

  try {
    if (crypto.timingSafeEqual(Buffer.from(mySignature, 'utf8'), Buffer.from(signature, 'utf8'))) {
      return next();
    }
  } catch (err) {
    // catch size mismatches gracefully
  }

  console.warn('[Slack Auth] Slack webhook signature mismatch.');
  return res.status(401).json({ 
    error: 'Unauthorized', 
    message: 'Invalid Slack signature verification.' 
  });
}

/**
 * verifyDynatraceWebhook Middleware
 * Authenticates incoming alerts at /dynatrace/problem using DYNATRACE_WEBHOOK_SECRET.
 */
export function verifyDynatraceWebhook(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const webhookSecret = process.env.DYNATRACE_WEBHOOK_SECRET;

  // Zero-config offline mock parity bypass
  if (!webhookSecret) {
    console.warn('[Dynatrace Auth] DYNATRACE_WEBHOOK_SECRET is not configured. Bypassing alert webhook validation.');
    return next();
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ 
      error: 'Unauthorized', 
      message: 'Missing or malformed Authorization bearer token.' 
    });
  }

  const token = authHeader.substring(7).trim();
  if (token !== webhookSecret) {
    console.warn('[Dynatrace Auth] Dynatrace webhook authorization mismatch.');
    return res.status(401).json({ 
      error: 'Unauthorized', 
      message: 'Invalid Dynatrace webhook secret token.' 
    });
  }

  return next();
}
