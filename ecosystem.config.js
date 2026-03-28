module.exports = {
  apps: [
    {
      name: 'machine-detector',
      script: 'src/server.js',
      cwd: '/var/www/machine-detector',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '256M',
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
      },
      error_file: '/var/www/machine-detector/logs/err.log',
      out_file: '/var/www/machine-detector/logs/out.log',
      log_file: '/var/www/machine-detector/logs/combined.log',
      time: true,
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },
  ],
};
