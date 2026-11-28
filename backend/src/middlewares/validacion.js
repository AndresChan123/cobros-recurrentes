const { validationResult } = require('express-validator');

function validarCampos(req, res, next) {
  const errores = validationResult(req);
  if (!errores.isEmpty()) {
    return res.status(400).json({
      error: 'Datos de entrada inválidos.',
      detalles: errores.array().map((e) => ({
        campo: e.path,
        mensaje: e.msg
      }))
    });
  }
  return next();
}

module.exports = { validarCampos };
