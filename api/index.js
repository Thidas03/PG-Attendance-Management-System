const connectDB = require('../backend/config/db');
const app = require('../backend/server');

module.exports = async (req, res) => {
  try {
    await connectDB();
    return app(req, res);
  } catch (err) {
    console.error('Vercel API Error:', err.message);
    return res.status(500).json({
      message: 'Database connection failed. Check MONGO_URI environment variable in Vercel.',
    });
  }
};
