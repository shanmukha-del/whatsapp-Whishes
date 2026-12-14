import mongoose from 'mongoose';

const hostSettingsSchema = new mongoose.Schema(
  {
    singletonKey: {
      type: String,
      default: 'primary_host_config',
      unique: true,
    },
    collegeName: {
      type: String,
      default: 'Vemu Institute of Technology',
      trim: true,
    },
    hostWhatsappNumber: {
      type: String,
      default: '',
      trim: true,
    },
    hostEmail: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
    },
    hostSenderName: {
      type: String,
      default: 'Vemu Institute of Technology Wishes',
      trim: true,
    },
    smtpHost: {
      type: String,
      default: 'smtp.gmail.com',
      trim: true,
    },
    smtpPort: {
      type: Number,
      default: 465,
    },
    smtpSecure: {
      type: Boolean,
      default: true,
    },
    smtpUser: {
      type: String,
      default: '',
      trim: true,
    },
    smtpPassEncrypted: {
      type: String,
      default: '',
    },
    emailMode: {
      type: String,
      enum: ['apps_script', 'brevo', 'smtp'],
      default: 'apps_script',
    },
    appsScriptUrl: {
      type: String,
      default: '',
      trim: true,
    },
    brevoApiKeyEncrypted: {
      type: String,
      default: '',
    },
    wishesSiteUrl: {
      type: String,
      default: process.env.WISHES_SITE_URL || 'http://localhost:5500',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

export const HostSettings = mongoose.model('HostSettings', hostSettingsSchema);
