import jwt from 'jsonwebtoken'

/**
 * Secret JWT : obligatoire.
 * Un secret par défaut rendrait les jetons forgeables et identiques
 * d'un environnement à l'autre. On refuse donc de démarrer sans lui.
 */
export const JWT_SECRET = process.env.JWT_SECRET

if (!JWT_SECRET || JWT_SECRET.length < 16) {
  console.error(
    '\n❌ JWT_SECRET absent ou trop court (16 caractères minimum).\n' +
    '   Ajoutez-le dans .env, par exemple :\n' +
    "   node -e \"console.log('JWT_SECRET='+require('crypto').randomBytes(48).toString('hex'))\" >> .env\n"
  )
  process.exit(1)
}

export function signToken(payload, expiresIn) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn })
}

export function verifyToken(req, res, next) {
  const authHeader = req.headers['authorization']
  if (!authHeader) return res.status(401).json({ error: 'Accès refusé. Jeton manquant.' })

  const [scheme, token] = authHeader.split(' ')
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Accès refusé. En-tête attendu : "Bearer <jeton>".' })
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET)
    next()
  } catch {
    res.status(401).json({ error: 'Jeton invalide ou expiré.' })
  }
}

export function restrictTo(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Vous n'avez pas l'autorisation d'accéder à cette ressource." })
    }
    next()
  }
}
