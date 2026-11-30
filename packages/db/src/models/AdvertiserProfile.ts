import mongoose, { type InferSchemaType, type Model } from "mongoose";
const { Schema, model, models } = mongoose;

/**
 * Cached profile of a Google Ads advertiser account (from the public Google
 * Ads Transparency Center): verified name, country and the websites/brands
 * their ads point to. `data` is shaped by apps/admin/lib/intelligence/adsTransparency.ts.
 */
const AdvertiserProfileSchema = new Schema(
  {
    advertiserId: { type: String, required: true, unique: true },
    name: { type: String, default: null },
    data: { type: Schema.Types.Mixed, default: null },
    fetchedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export type IAdvertiserProfile = InferSchemaType<typeof AdvertiserProfileSchema>;

export const AdvertiserProfile: Model<IAdvertiserProfile> =
  (models.AdvertiserProfile as Model<IAdvertiserProfile>) ?? model<IAdvertiserProfile>("AdvertiserProfile", AdvertiserProfileSchema);
