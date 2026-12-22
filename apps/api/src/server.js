import { createApp } from "./app.js";
import { loadConfig } from "./config/env.js";

const config = loadConfig();
const app = createApp({ config });

app.listen(config.port, () => {
  console.log(`[dockkey-api] berjalan di http://localhost:${config.port} (${config.isProduction ? "production" : "development"})`);
});
