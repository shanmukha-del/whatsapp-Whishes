import mongoose from 'mongoose';

const scheduledWishSchema = new mongoose.Schema(
  {
    wishId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    staffId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Staff',
      required: true,
    },
    staffName: { type: String, required: true },
    gender: { type: String, default: 'Other' },
    designation: { type: String, default: '' },
    department: { type: String, default: '' },
    whatsappNumber: { type: String, required: true },
    email: { type: String, required: true },
    eventType: {
      type: String,
      enum: ['birthday', 'anniversary'],
      required: true,
    },
    eventDate: {
      type: String,
      required: true,
      index: true,
    },
    age: { type: Number, default: null },
    milestoneYears: { type: Number, default: null },
    displayName: { type: String, default: '' },
    salutationLine: { type: String, default: '' },
    headline: { type: String, default: '' },
    profile: {
      tierKey: String,
      tierLabel: String,
      badgeText: String,
      pedharikamLine: String,
      encouragementLine: String,
      workImpactLine: String,
    },
    webMessage: { type: String, default: '' },
    whatsappText: { type: String, default: '' },
    emailSubject: { type: String, default: '' },
    wishLink: { type: String, default: '' },

    // Temporary generated poster storage: cleared automatically 24 hours after dispatch
    // so only the two base templates remain permanently stored.
    imageTempBase64: { type: String, default: null },
    imageTempFilename: { type: String, default: null },
    imageStatus: {
      type: String,
      enum: ['pending', 'ready', 'wiped'],
      default: 'pending',
    },
    imageExpiresAt: { type: Date, default: null, index: true },

    status: {
      type: String,
      enum: ['scheduled', 'sent', 'partial', 'failed'],
      default: 'scheduled',
      index: true,
    },
    analyzedAt: { type: Date, default: Date.now },
    sentAt: { type: Date, default: null },
    senderWhatsappUsed: { type: String, default: '' },
    senderEmailUsed: { type: String, default: '' },
    whatsappStatus: {
      type: String,
      enum: ['pending', 'sent', 'skipped', 'failed'],
      default: 'pending',
    },
    whatsappError: { type: String, default: '' },
    emailStatus: {
      type: String,
      enum: ['pending', 'sent', 'skipped', 'failed'],
      default: 'pending',
    },
    emailError: { type: String, default: '' },
  },
  {
    timestamps: true,
  }
);

scheduledWishSchema.index({ staffId: 1, eventType: 1, eventDate: 1 }, { unique: true });
scheduledWishSchema.index({ eventDate: -1, createdAt: -1 });
scheduledWishSchema.index({ imageStatus: 1, imageExpiresAt: 1 });

export const ScheduledWish = mongoose.model('ScheduledWish', scheduledWishSchema);
