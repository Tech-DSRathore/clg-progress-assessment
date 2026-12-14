import mongoose from "mongoose";

// Info about a file stored in GridFS (the file bytes live in MongoDB "uploads" bucket)
const fileSchema = new mongoose.Schema(
  {
    fileId: { type: mongoose.Schema.Types.ObjectId, required: true }, // GridFS id
    name: { type: String, required: true },  // original file name
    size: { type: Number, required: true },  // bytes
    mime: { type: String, required: true },  // e.g. application/pdf
  },
  { _id: false }
);

export default fileSchema;