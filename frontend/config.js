/**
 * Configuración pública del cliente web (v1.0.0)
 * - En ejecución integrada con Express o mismo dominio, deje API_BASE_URL vacío ('').
 * - En despliegue separado (ej. Static Site en Render), coloque la URL base de la API,
 *   por ejemplo: 'https://cobros-recurrentes-api.onrender.com'
 */
window.APP_CONFIG = {
  API_BASE_URL: '',
  ZONA_HORARIA: 'America/Merida',
  VERSION: '1.0.0',
  MODO_MANTENIMIENTO: false
};
