import mongoose, { Schema, Model } from 'mongoose';
import bcrypt from 'bcrypt';
import { IUser, IUserMethods, UserDocument } from '../types/index.js';

type UserModel = Model<IUser, {}, IUserMethods>;

const userSchema = new Schema<IUser, UserModel, IUserMethods>(
  {
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      trim: true,
      minlength: [3, 'Username must be at least 3 characters'],
      maxlength: [30, 'Username cannot exceed 30 characters'],
      index: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false, // Don't include password by default in queries
    },
    avatar: {
      type: String,
      default: '',
    },
    isOnline: {
      type: Boolean,
      default: false,
      index: true,
    },
    lastSeen: {
      type: Date,
      default: Date.now,
    },
    refreshTokens: {
      type: [String],
      default: [],
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc: any, ret: Record<string, any>) {
        ret.password = undefined;
        ret.refreshTokens = undefined;
        ret.__v = undefined;
        return ret;
      },
    },
  }
);

// Indexes for performance
userSchema.index({ username: 'text', email: 'text' }); // Text search
userSchema.index({ isOnline: 1, lastSeen: -1 }); // Online users query

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error as Error);
  }
});

// Compare password method
userSchema.methods.comparePassword = async function (
  candidatePassword: string
): Promise<boolean> {
  try {
    return await bcrypt.compare(candidatePassword, this.password);
  } catch {
    return false;
  }
};

// Custom toJSON method
userSchema.methods.toJSON = function (): Omit<IUser, 'password' | 'refreshTokens'> {
  const obj = this.toObject();
  delete (obj as any).password;
  delete (obj as any).refreshTokens;
  delete (obj as any).__v;
  return obj as Omit<IUser, 'password' | 'refreshTokens'>;
};

export const User = mongoose.model<IUser, UserModel>('User', userSchema);
