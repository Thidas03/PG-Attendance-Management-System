const { z } = require('zod');
const User = require('../models/User');

const createUserSchema = z.object({
  name: z.string().trim().min(2),
  username: z
    .string()
    .trim()
    .min(3)
    .regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(6),
  role: z.enum(['ADMIN', 'ATTENDANCE_STAFF']),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).optional(),
  role: z.enum(['ADMIN', 'ATTENDANCE_STAFF']).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).optional(),
});

// GET /api/users
exports.getUsers = async (req, res, next) => {
  try {
    const users = await User.find().select('-passwordHash').sort({ createdAt: -1 });
    res.json({ users });
  } catch (err) {
    next(err);
  }
};

// POST /api/users
exports.createUser = async (req, res, next) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.errors.map((e) => e.message).join(', '),
      });
    }

    const { name, username, password, role } = parsed.data;
    const existing = await User.findOne({ username: username.toLowerCase() });
    if (existing) {
      return res.status(409).json({ message: 'Username already exists.' });
    }

    const passwordHash = await User.hashPassword(password);
    const user = await User.create({
      name,
      username: username.toLowerCase(),
      passwordHash,
      role,
      isActive: true,
    });

    res.status(201).json({
      user: {
        id: user._id,
        name: user.name,
        username: user.username,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/users/:id
exports.updateUser = async (req, res, next) => {
  try {
    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.errors.map((e) => e.message).join(', '),
      });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    // Prevent admin from deactivating themselves or removing their own admin role
    if (String(user._id) === String(req.user._id)) {
      if (parsed.data.isActive === false) {
        return res.status(400).json({ message: 'You cannot deactivate your own account.' });
      }
      if (parsed.data.role && parsed.data.role !== 'ADMIN') {
        return res.status(400).json({ message: 'You cannot remove your own ADMIN role.' });
      }
    }

    if (parsed.data.name !== undefined) user.name = parsed.data.name;
    if (parsed.data.role !== undefined) user.role = parsed.data.role;
    if (parsed.data.isActive !== undefined) user.isActive = parsed.data.isActive;
    if (parsed.data.password) {
      user.passwordHash = await User.hashPassword(parsed.data.password);
    }

    await user.save();

    res.json({
      user: {
        id: user._id,
        name: user.name,
        username: user.username,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
};
