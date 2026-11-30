import mongoose, { type InferSchemaType, type Model } from "mongoose";
const { Schema, model, models } = mongoose;

/**
 * Saved results of advertiser searches (by name or website) from the Google
 * Ads Transparency Center, so repeat searches don't call Google again.
 * `key` is "name:<query>" or "domain:<domain>".
 */
const AdLookupCacheSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    data: { type: Schema.Types.Mixed, default: null },
    fetchedAt: { type: Date, required: true },
  },
  { timestamps: false }
);

export type IAdLookupCache = InferSchemaType<typeof AdLookupCacheSchema>;

export const AdLookupCache: Model<IAdLookupCache> =
  (models.AdLookupCache as Model<IAdLookupCache>) ?? model<IAdLookupCache>("AdLookupCache", AdLookupCacheSchema);
