import "dotenv/config";
import app from "./app.js";
import { connectDB } from "./config/db.js";

const PORT = Number(process.env.PORT) || 5000;
const MONGODB_URI = process.env.MONGODB_URI;

async function startServer() {
  try {
    await connectDB(MONGODB_URI);
    app.listen(PORT, () => {
      console.log(`OpsBeacon API running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start OpsBeacon API:", error.message);
    process.exit(1);
  }
}

startServer();
