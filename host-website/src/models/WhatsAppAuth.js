import mongoose from 'mongoose';

const whatsappAuthSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    data: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

export const WhatsAppAuth = mongoose.model('WhatsAppAuth', whatsappAuthSchema);
