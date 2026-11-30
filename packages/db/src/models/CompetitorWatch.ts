import mongoose, { type InferSchemaType, type Model } from "mongoose";
const { Schema, model, models } = mongoose;

/** A Google Ads advertiser account the admin follows (Store Checker → Competitors). */
const CompetitorWatchSchema = new Schema(
  {
    advertiserId: { type: String, required: true, unique: true },
    name: { type: String, default: null },
    country: { type: String, default: null },
    lastScanAt: { type: Date, default: null },
    lastError: { type: String, default: null },
    addedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

export type ICompetitorWatch = InferSchemaType<typeof CompetitorWatchSchema>;

export const CompetitorWatch: Model<ICompetitorWatch> =
  (models.CompetitorWatch as Model<ICompetitorWatch>) ?? model<ICompetitorWatch>("CompetitorWatch", CompetitorWatchSchema);
