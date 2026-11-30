import mongoose, { type InferSchemaType, type Model } from "mongoose";
const { Schema, model, models } = mongoose;

/**
 * Something a watched competitor changed, found by a scan: started a store,
 * stopped one, or — when several stop the same store together — a likely
 * brand-bidding ban ("ban_signal", advertiserId null).
 */
const CompetitorAlertSchema = new Schema(
  {
    kind: { type: String, enum: ["started", "stopped", "ban_signal"], required: true },
    advertiserId: { type: String, default: null },
    advertiserName: { type: String, default: null },
    brand: { type: String, required: true },
    /** Lower-case letters/digits only — groups spellings of the same store. */
    brandKey: { type: String, required: true },
    detail: { type: String, default: "" },
    adUrl: { type: String, default: null },
    seen: { type: Boolean, default: false },
  },
  { timestamps: true }
);

CompetitorAlertSchema.index({ createdAt: -1 });
CompetitorAlertSchema.index({ brandKey: 1, kind: 1, createdAt: -1 });

export type ICompetitorAlert = InferSchemaType<typeof CompetitorAlertSchema>;

export const CompetitorAlert: Model<ICompetitorAlert> =
  (models.CompetitorAlert as Model<ICompetitorAlert>) ?? model<ICompetitorAlert>("CompetitorAlert", CompetitorAlertSchema);
