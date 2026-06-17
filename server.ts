import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Middleware para registrar cada petición HTTP en la terminal
  app.use((req, res, next) => {
    // Evitar loggear peticiones internas de Vite y recursos estáticos para no saturar la terminal
    if (!req.url.startsWith("/@") && !req.url.startsWith("/src/") && !req.url.startsWith("/node_modules/")) {
        console.log(`[${new Date().toISOString()}] HTTP ${req.method} petición a ${req.url}`);
    }
    next();
  });

  // Endpoints de nuestra API (Métodos HTTP)
  app.get("/api/health", (req, res) => {
    console.log("✅ Endpoint de estado consultado. El servidor y la terminal funcionan.");
    res.json({ status: "ok", message: "Servidor activo" });
  });

  // Vite middleware para desarrollo
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`\n==============================================`);
    console.log(`🚀 API + Frontend Servidor Iniciado`);
    console.log(`📡 URL: http://localhost:${PORT}`);
    console.log(`==============================================\n`);
  });
}

startServer();
