const jwt = require('jsonwebtoken');
const config = require('../config/env');

function verificarToken(req, res, next) {
  const authHeader = req.headers.authorization || '';
  let token = null;

  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  }

  if (!token) {
    return res.status(401).json({
      error: 'No autorizado. Inicie sesión para continuar.'
    });
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    req.usuario = {
      id: payload.sub,
      correo: payload.correo,
      nombre: payload.nombre,
      rol: payload.rol,
      nombre_negocio: payload.nombre_negocio
    };
    return next();
  } catch (_err) {
    return res.status(401).json({
      error: 'La sesión expiró o el token no es válido. Inicie sesión nuevamente.'
    });
  }
}

module.exports = { verificarToken };
