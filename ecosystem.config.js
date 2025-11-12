module.exports = {
  apps: [{
    // Nombre de la aplicación
    name: 'gmail-payment-reminder',

    // Script a ejecutar. 'npm' es el comando, y 'start' es el argumento.
    // Esto ejecutará 'npm start'
    script: 'npm',
    args: 'start',

    // Directorio de trabajo. ¡Esta es la clave para evitar errores!
    // PM2 se moverá a esta carpeta antes de ejecutar el script.
    cwd: '/home/server/python/',

    // No reiniciar automáticamente al cambiar archivos (mejor para producción)
    watch: false,
  }]
};