/* Real Sentinel-2 photos of the events, from the pass after each one. They are only for the
   look of the map. scripts/docs_images.py makes them, snapped outward to whole 640 m tiles;
   the corners are that frame in degrees, clockwise from the north-west. */
const photo = (file, corners) => ({ url: `${import.meta.env.BASE_URL}assets/docs/${file}.webp`, corners });

export const PHOTOS = {
  thessaly_flood_2023: photo("flood-after", [[22.73291, 39.51786], [22.88918, 39.51542], [22.88591, 39.39439], [22.72991, 39.39681]]),
  palisades_wildfire_2025: photo("fire-after", [[-118.60471, 34.11437], [-118.47984, 34.11594], [-118.47794, 34.00631], [-118.60265, 34.00475]]),
};
