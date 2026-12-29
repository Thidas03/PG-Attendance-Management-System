const jwt = require('jsonwebtoken');
const { z } = require('zod');
const User = require('../models/User');

const setupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username can only contain letters, numbers, ., _, -'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

const generateToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role, username: user.username },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '12h' }
  );
};

// GET /api/auth/setup-status
exports.getSetupStatus = async (req, res, next) => {
  try {
    const userCount = await User.countDocuments();
    res.json({ needsSetup: userCount === 0 });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/setup
exports.setupInitialAdmin = async (req, res, next) => {
  try {
    const userCount = await User.countDocuments();
    if (userCount > 0) {
      return res.status(403).json({
        message: 'Initial setup has already been completed. Please log in.',
      });
    }

    const parsed = setupSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.errors.map((e) => e.message).join(', '),
      });
    }

    const { name, username, password } = parsed.data;
    const passwordHash = await User.hashPassword(password);

    const admin = await User.create({
      name,
      username: username.toLowerCase(),
      passwordHash,
      role: 'ADMIN',
      isActive: true,
      lastLoginAt: new Date(),
    });

    const token = generateToken(admin);

    res.status(201).json({
      token,
      user: {
        id: admin._id,
        name: admin.name,
        username: admin.username,
        role: admin.role,
        isActive: admin.isActive,
      },
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/login
exports.login = async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.errors.map((e) => e.message).join(', '),
      });
    }

    const { username, password } = parsed.data;
    const user = await User.findOne({ username: username.toLowerCase() }).select('+passwordHash');

    if (!user) {
      return res.status(401).json({ message: 'Invalid username or password.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'This account has been deactivated. Contact an administrator.' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid username or password.' });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = generateToken(user);

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        username: user.username,
        role: user.role,
        isActive: user.isActive,
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/auth/me
exports.getMe = async (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      name: req.user.name,
      username: req.user.username,
      role: req.user.role,
      isActive: req.user.isActive,
    },
  });
};
