import jwt from 'jsonwebtoken'

const JWT_SECRET = process.env.JWT_SECRET || 'livigo-super-secret-key-12345'

export function verifyToken(req, res, next) {
  const authHeader = req.headers['authorization']
  if (!authHeader) return res.status(401).json({ error: 'Accès refusé. Jeton manquant.' })

  const token = authHeader.split(' ')[1]
  if (!token) return res.status(401).json({ error: 'Accès refusé. Format de jeton invalide.' })

  try {
    const verified = jwt.verify(token, JWT_SECRET)
    req.user = verified
    next()
  } catch (err) {
    res.status(403).json({ error: 'Jeton invalide ou expiré.' })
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
