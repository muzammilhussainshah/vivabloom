import mongoose, { type InferSchemaType, type Model } from "mongoose";
const { Schema, model, models } = mongoose;

/**
 * One saved reading of an advertiser (every refresh/scan adds one), so the
 * admin can see how their stores changed over time. `brands` is a compact
 * list: { brand, key, firstShown, lastShown, ads, live }.
 */
const AdvertiserSnapshotSchema = new Schema(
  {
    advertiserId: { type: String, required: true },
    takenAt: { type: Date, required: true },
    name: { type: String, default: null },
    totalAdsLabel: { type: String, default: null },
    adsLoaded: { type: Number, default: 0 },
    brandCount: { type: Number, default: 0 },
    liveBrandCount: { type: Number, default: 0 },
    domainCount: { type: Number, default: 0 },
    brands: { type: Schema.Types.Mixed, default: [] },
  },
  { timestamps: false }
);

AdvertiserSnapshotSchema.index({ advertiserId: 1, takenAt: -1 });

export type IAdvertiserSnapshot = InferSchemaType<typeof AdvertiserSnapshotSchema>;

export const AdvertiserSnapshot: Model<IAdvertiserSnapshot> =
  (models.AdvertiserSnapshot as Model<IAdvertiserSnapshot>) ?? model<IAdvertiserSnapshot>("AdvertiserSnapshot", AdvertiserSnapshotSchema);
