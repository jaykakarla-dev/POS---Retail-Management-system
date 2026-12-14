import { createAureliaApp } from './app.js';

const PORT = Number(process.env.PORT ?? 4000);
const { server } = createAureliaApp();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`AureliaPOS Retail OS server listening on http://localhost:${PORT}`);
});
