import mongoose from 'mongoose';

const staffSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Staff name is required'],
      trim: true,
      maxlength: 120,
    },
    gender: {
      type: String,
      enum: ['Male', 'Female', 'Other'],
      required: [true, 'Gender is required'],
    },
    dob: {
      type: String,
      required: [true, 'Date of Birth (YYYY-MM-DD) is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'dob must be YYYY-MM-DD'],
    },
    anniversaryDate: {
      type: String,
      default: '',
      validate: {
        validator: (v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v),
        message: 'anniversaryDate must be empty or YYYY-MM-DD',
      },
    },
    whatsappNumber: {
      type: String,
      required: [true, 'WhatsApp number is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
    },
    designation: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    department: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    joinedYear: {
      type: Number,
      default: null,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 250,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

staffSchema.index({ name: 1 });
staffSchema.index({ dob: 1 });
staffSchema.index({ anniversaryDate: 1 });
staffSchema.index({ createdAt: -1 });

export const Staff = mongoose.model('Staff', staffSchema);
