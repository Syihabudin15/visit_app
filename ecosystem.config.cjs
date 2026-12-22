module.exports = {
  apps: [
    {
      name: "visit_app",
      script: "node_modules/next/dist/bin/next",
      args: "start",
      instances: 1, // ⬅️ WAJIB 1
      exec_mode: "fork", // ⬅️ lebih hemat daripada cluster
      autorestart: true,
      watch: false,
      max_memory_restart: "768M",
      env: {
        NODE_ENV: "production",
        PORT: 3001,
        NEXT_SERVER_ACTIONS_ENCRYPTION_KEY:
          "VS5JQq6Nsu73wVZEF4j4BFGMEzymKgD3XNZ0eL+BDCU=",
        WA_PORT: 3002,
        WA_WORKER_SECRET: "wa-secret",
        CRON_WORKER_SECRET: "cron-secret",
      },
    },
  ],
};
