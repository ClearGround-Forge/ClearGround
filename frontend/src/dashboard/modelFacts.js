// Real results, copied from ml/artifacts/benchmarks.json and train_metrics.json. Update them here
// when those files change. A live /predict answer also carries the sizes and times (`benchmarks`).
export const TEST_PHOTOS = 2700;   // the tenth of EuroSAT's 27,000 photos kept aside for testing
export const BATCH = 64;           // photos read at once

const wrong = (accuracy) => Math.round((1 - accuracy) * TEST_PHOTOS);

export const MODELS = [
  { id: "fp32", name: "Full model", size_mb: 44.72, batch_ms: 114.92, tile_ms: 1.796, accuracy: 0.9874, wrong: wrong(0.9874) },
  { id: "int8", name: "Small model", size_mb: 11.3, batch_ms: 70.56, tile_ms: 1.103, accuracy: 0.9856, wrong: wrong(0.9856) },
];

// F1 on the test photos, full model only
export const LAND_SCORES = {
  Residential: 0.9967, Industrial: 0.992, Highway: 0.9742, "Annual Crop": 0.9836,
  Pasture: 0.9841, Forest: 0.9967, River: 0.9882,
};
